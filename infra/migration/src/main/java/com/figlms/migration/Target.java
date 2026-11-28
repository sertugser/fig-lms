package com.figlms.migration;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * Writes into the new system's database so that running the migration again changes nothing: a row is found again
 * by the Moodle id it came from ({@code mig_id_map}) or by its natural key, compared column by column, and only
 * updated when a value differs.
 */
final class Target {

    private final Db db;
    private final Report report;

    Target(Db db, Report report) {
        this.db = db;
        this.report = report;
        db.update("""
                CREATE TABLE IF NOT EXISTS mig_id_map (
                    entity    VARCHAR(40) NOT NULL,
                    moodle_id BIGINT      NOT NULL,
                    fig_id    BIGINT      NOT NULL,
                    PRIMARY KEY (entity, moodle_id)
                )""");
    }

    Db db() {
        return db;
    }

    /** The new system's id of a Moodle row migrated before, if that row still exists. */
    Optional<Long> mapped(String entity, long moodleId, String table) {
        return db.one("SELECT fig_id FROM mig_id_map WHERE entity = ? AND moodle_id = ?", entity, moodleId)
                .map(r -> r.lng("fig_id"))
                .filter(id -> db.count("SELECT COUNT(*) FROM " + table + " WHERE id = ?", id) == 1);
    }

    /**
     * Saves a row of a table with a generated {@code id}. {@code naturalKey} finds a row that exists already, for
     * example one of the Flyway sample data, so the migration adopts it instead of adding a copy.
     */
    long save(String entity, String table, long moodleId, Supplier<Optional<Long>> naturalKey,
            LinkedHashMap<String, Object> columns) {
        return save(entity, table, moodleId, naturalKey, columns, new LinkedHashMap<>());
    }

    /**
     * As above; {@code insertOnly} columns are written only when the row is new, so an adopted row keeps its own
     * values (for example the creation time of a sample account, or a path that is set after the insert).
     */
    long save(String entity, String table, long moodleId, Supplier<Optional<Long>> naturalKey,
            LinkedHashMap<String, Object> columns, LinkedHashMap<String, Object> insertOnly) {
        // A natural-key hit is adopted only when no other Moodle row owns it already: two Moodle rows with the same
        // natural key (two assignments with one name) must stay two rows.
        Optional<Long> existing = mapped(entity, moodleId, table).or(() -> naturalKey.get().filter(id -> db.count(
                "SELECT COUNT(*) FROM mig_id_map WHERE entity = ? AND fig_id = ? AND moodle_id <> ?", entity, id, moodleId) == 0));
        long id;
        if (existing.isPresent()) {
            id = existing.get();
            updateIfChanged(entity, table, Map.of("id", id), columns);
        } else {
            LinkedHashMap<String, Object> all = new LinkedHashMap<>(columns);
            all.putAll(insertOnly);
            List<String> names = new ArrayList<>(all.keySet());
            id = db.insert("INSERT INTO " + table + " (" + String.join(", ", names) + ") VALUES ("
                    + String.join(", ", names.stream().map(n -> "?").toList()) + ")", all.values().toArray());
            report.inserted(entity);
        }
        db.update("DELETE FROM mig_id_map WHERE entity = ? AND moodle_id = ?", entity, moodleId);
        db.update("INSERT INTO mig_id_map (entity, moodle_id, fig_id) VALUES (?, ?, ?)", entity, moodleId, id);
        return id;
    }

    /** Saves a row identified by its key columns (a primary or unique key), for tables without a generated id. */
    void saveKeyed(String entity, String table, LinkedHashMap<String, Object> key, LinkedHashMap<String, Object> columns) {
        List<Object> keyValues = new ArrayList<>(key.values());
        String where = where(key);
        if (db.count("SELECT COUNT(*) FROM " + table + " WHERE " + where, keyValues.toArray()) == 0) {
            LinkedHashMap<String, Object> all = new LinkedHashMap<>(key);
            all.putAll(columns);
            List<String> names = new ArrayList<>(all.keySet());
            db.update("INSERT INTO " + table + " (" + String.join(", ", names) + ") VALUES ("
                    + String.join(", ", names.stream().map(n -> "?").toList()) + ")", all.values().toArray());
            report.inserted(entity);
        } else {
            updateIfChanged(entity, table, key, columns);
        }
    }

    private void updateIfChanged(String entity, String table, Map<String, Object> key, LinkedHashMap<String, Object> columns) {
        if (columns.isEmpty()) {
            report.unchanged(entity);
            return;
        }
        Db.Row current = db.one("SELECT " + String.join(", ", columns.keySet()) + " FROM " + table + " WHERE " + where(key),
                key.values().toArray()).orElseThrow();
        boolean same = columns.entrySet().stream()
                .allMatch(c -> Objects.equals(normalize(current.get(c.getKey())), normalize(c.getValue())));
        if (same) {
            report.unchanged(entity);
            return;
        }
        List<Object> params = new ArrayList<>(columns.values());
        params.addAll(key.values());
        db.update("UPDATE " + table + " SET " + String.join(", ", columns.keySet().stream().map(n -> n + " = ?").toList())
                + " WHERE " + where(key), params.toArray());
        report.updated(entity);
    }

    private static String where(Map<String, Object> key) {
        return String.join(" AND ", key.keySet().stream().map(k -> k + " = ?").toList());
    }

    /** Makes values of the two drivers comparable: numbers by value, times as instants. */
    static Object normalize(Object v) {
        if (v instanceof Number n) {
            return new BigDecimal(n.toString()).stripTrailingZeros();
        }
        if (v instanceof Timestamp t) {
            return t.toInstant();
        }
        if (v instanceof OffsetDateTime t) {
            return t.toInstant();
        }
        if (v instanceof ZonedDateTime t) {
            return t.toInstant();
        }
        if (v instanceof Instant) {
            return v;
        }
        return v;
    }

    static LinkedHashMap<String, Object> cols(Object... namesAndValues) {
        LinkedHashMap<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < namesAndValues.length; i += 2) {
            map.put((String) namesAndValues[i], namesAndValues[i + 1]);
        }
        return map;
    }
}
