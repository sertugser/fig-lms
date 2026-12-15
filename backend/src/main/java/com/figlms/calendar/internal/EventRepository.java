package com.figlms.calendar.internal;

import static com.figlms.Sql.instant;
import static com.figlms.Sql.nullableLong;
import static com.figlms.Sql.ts;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

/** The {@code cal_event} table (V17). */
@Repository
class EventRepository {

    enum Type { USER, COURSE, SITE }

    record EventRow(long id, Type type, String name, String description, String location, Long courseId, long userId,
            Instant startAt, long durationSeconds, Long repeatId, Instant timeCreated, Instant timeModified) {
    }

    private final JdbcClient jdbc;

    EventRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    long insert(EventRow e, Instant now) {
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql("""
                INSERT INTO cal_event (type, name, description, location, course_id, user_id, start_at, duration_seconds,
                    repeat_id, time_created, time_modified)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(e.type().name(), e.name(), e.description(), e.location(), e.courseId(), e.userId(),
                        ts(e.startAt()), e.durationSeconds(), e.repeatId(), ts(now), ts(now))
                .update(keys, "id");
        return keys.getKey().longValue();
    }

    void setRepeat(long id, Long repeatId) {
        jdbc.sql("UPDATE cal_event SET repeat_id = ? WHERE id = ?").params(repeatId, id).update();
    }

    void update(EventRow e, Instant now) {
        jdbc.sql("UPDATE cal_event SET name = ?, description = ?, location = ?, start_at = ?, duration_seconds = ?, time_modified = ? WHERE id = ?")
                .params(e.name(), e.description(), e.location(), ts(e.startAt()), e.durationSeconds(), ts(now), e.id())
                .update();
    }

    void delete(long id) {
        jdbc.sql("DELETE FROM cal_event WHERE id = ?").param(id).update();
    }

    Optional<EventRow> find(long id) {
        return jdbc.sql("SELECT * FROM cal_event WHERE id = ?").param(id).query(EventRepository::row).optional();
    }

    List<EventRow> series(long repeatId) {
        return jdbc.sql("SELECT * FROM cal_event WHERE repeat_id = ? ORDER BY start_at, id").param(repeatId)
                .query(EventRepository::row).list();
    }

    /**
     * Events that overlap {@code [from, to)} and that the user may see: their own user events, site events and the
     * events of the given courses.
     */
    List<EventRow> visible(long userId, Collection<Long> courseIds, Instant from, Instant to) {
        String courses = courseIds.isEmpty() ? "" : " OR (type = 'COURSE' AND course_id IN (:courses))";
        var sql = jdbc.sql("""
                SELECT * FROM cal_event
                WHERE start_at < :to AND start_at >= :earliest
                  AND ((type = 'USER' AND user_id = :user) OR type = 'SITE'""" + courses + ")"
                + " ORDER BY start_at, id")
                .param("to", ts(to)).param("earliest", ts(from.minusSeconds(MAX_DURATION_SECONDS)))
                .param("user", userId);
        if (!courseIds.isEmpty()) {
            sql = sql.param("courses", courseIds);
        }
        return sql.query(EventRepository::row).list().stream()
                .filter(e -> !e.startAt().isBefore(from) || e.startAt().plusSeconds(e.durationSeconds()).isAfter(from))
                .toList();
    }

    /** Longest event the service accepts, so a window query knows how far back an overlapping event can start. */
    static final long MAX_DURATION_SECONDS = 366L * 24 * 3600;

    private static EventRow row(ResultSet rs, int n) throws SQLException {
        return new EventRow(rs.getLong("id"), Type.valueOf(rs.getString("type")), rs.getString("name"),
                rs.getString("description"), rs.getString("location"), nullableLong(rs, "course_id"),
                rs.getLong("user_id"), instant(rs, "start_at"), rs.getLong("duration_seconds"),
                nullableLong(rs, "repeat_id"), instant(rs, "time_created"), instant(rs, "time_modified"));
    }
}
