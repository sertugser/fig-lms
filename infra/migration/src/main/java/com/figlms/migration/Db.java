package com.figlms.migration;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Savepoint;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** A thin JDBC helper: rows as maps with lower-case column names, and plain SQL that runs on PostgreSQL and H2. */
final class Db {

    /** A row read from a query. Numbers and texts are returned as JDBC gives them; the getters convert. */
    record Row(Map<String, Object> values) {

        Object get(String column) {
            return values.get(column);
        }

        Long longOrNull(String column) {
            Object v = values.get(column);
            return v == null ? null : ((Number) v).longValue();
        }

        long lng(String column) {
            Long v = longOrNull(column);
            return v == null ? 0L : v;
        }

        int integer(String column) {
            return (int) lng(column);
        }

        Double dbl(String column) {
            Object v = values.get(column);
            return v == null ? null : ((Number) v).doubleValue();
        }

        String str(String column) {
            Object v = values.get(column);
            return v == null ? null : v.toString();
        }

        boolean bool(String column) {
            Object v = values.get(column);
            if (v instanceof Boolean b) {
                return b;
            }
            return v != null && ((Number) v).longValue() != 0;
        }
    }

    private final Connection connection;

    Db(Connection connection) {
        this.connection = connection;
    }

    Connection connection() {
        return connection;
    }

    List<Row> query(String sql, Object... params) {
        try (PreparedStatement ps = prepare(sql, params); ResultSet rs = ps.executeQuery()) {
            ResultSetMetaData meta = rs.getMetaData();
            List<Row> rows = new ArrayList<>();
            while (rs.next()) {
                Map<String, Object> values = new LinkedHashMap<>();
                for (int i = 1; i <= meta.getColumnCount(); i++) {
                    values.put(meta.getColumnLabel(i).toLowerCase(), rs.getObject(i));
                }
                rows.add(new Row(values));
            }
            return rows;
        } catch (SQLException e) {
            throw new MigrationException("Query failed: " + sql, e);
        }
    }

    Optional<Row> one(String sql, Object... params) {
        List<Row> rows = query(sql, params);
        if (rows.size() > 1) {
            throw new MigrationException("Expected at most one row, got " + rows.size() + ": " + sql, null);
        }
        return rows.stream().findFirst();
    }

    Optional<Long> id(String sql, Object... params) {
        return one(sql, params).map(r -> r.lng("id"));
    }

    long count(String sql, Object... params) {
        return query(sql, params).getFirst().values().values().stream().map(v -> ((Number) v).longValue()).findFirst().orElse(0L);
    }

    int update(String sql, Object... params) {
        try (PreparedStatement ps = prepare(sql, params)) {
            return ps.executeUpdate();
        } catch (SQLException e) {
            throw new MigrationException("Update failed: " + sql, e);
        }
    }

    /** Runs an INSERT and returns the generated {@code id}. */
    long insert(String sql, Object... params) {
        try (PreparedStatement ps = connection.prepareStatement(sql, new String[] { "id" })) {
            bind(ps, params);
            ps.executeUpdate();
            try (ResultSet keys = ps.getGeneratedKeys()) {
                if (!keys.next()) {
                    throw new MigrationException("No generated id: " + sql, null);
                }
                return keys.getLong(1);
            }
        } catch (SQLException e) {
            throw new MigrationException("Insert failed: " + sql, e);
        }
    }

    /**
     * Runs one row's writes behind a savepoint. A row the new schema rejects (a CHECK or a unique key) is rolled back
     * alone and reported, instead of aborting the whole migration; PostgreSQL would otherwise refuse every later
     * statement of the transaction.
     */
    <T> Optional<T> guarded(java.util.function.Supplier<T> work, java.util.function.Consumer<String> onError) {
        Savepoint savepoint;
        try {
            savepoint = connection.setSavepoint();
        } catch (SQLException e) {
            throw new MigrationException("Savepoint failed", e);
        }
        try {
            T result = work.get();
            connection.releaseSavepoint(savepoint);
            return Optional.ofNullable(result);
        } catch (MigrationException e) {
            try {
                connection.rollback(savepoint);
            } catch (SQLException rollback) {
                e.addSuppressed(rollback);
                throw e;
            }
            onError.accept(rootMessage(e));
            return Optional.empty();
        } catch (SQLException e) {
            throw new MigrationException("Savepoint release failed", e);
        }
    }

    private static String rootMessage(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null) {
            t = t.getCause();
        }
        String message = t.getMessage() == null ? t.toString() : t.getMessage();
        int newline = message.indexOf('\n');
        return newline < 0 ? message : message.substring(0, newline);
    }

    private PreparedStatement prepare(String sql, Object... params) throws SQLException {
        PreparedStatement ps = connection.prepareStatement(sql);
        bind(ps, params);
        return ps;
    }

    private static void bind(PreparedStatement ps, Object... params) throws SQLException {
        for (int i = 0; i < params.length; i++) {
            Object p = params[i];
            if (p instanceof Instant instant) {
                ps.setTimestamp(i + 1, Timestamp.from(instant));
            } else {
                ps.setObject(i + 1, p);
            }
        }
    }

    /** Moodle stores times as Unix seconds and uses 0 for "not set". */
    static Instant time(Long unixSeconds) {
        return unixSeconds == null || unixSeconds == 0 ? null : Instant.ofEpochSecond(unixSeconds);
    }

    static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s;
    }
}
