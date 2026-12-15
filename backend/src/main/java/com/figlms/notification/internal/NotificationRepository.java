package com.figlms.notification.internal;

import static com.figlms.Sql.instant;
import static com.figlms.Sql.nullableLong;
import static com.figlms.Sql.ts;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The {@code ntf_*} tables of V18. */
@Repository
class NotificationRepository {

    record NotificationRow(long id, long userId, String type, Long courseId, Long actorId, String params, String link,
            Instant createdAt, Instant readAt) {
    }

    private final JdbcClient jdbc;

    NotificationRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    void insert(long userId, String type, Long courseId, Long actorId, String params, String link, Instant now) {
        jdbc.sql("INSERT INTO ntf_notification (user_id, type, course_id, actor_id, params, link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
                .params(userId, type, courseId, actorId, params, link, ts(now)).update();
    }

    /** The newest first; {@code before} pages back by id. */
    List<NotificationRow> of(long userId, boolean unreadOnly, int limit, Long before) {
        String sql = "SELECT * FROM ntf_notification WHERE user_id = :user"
                + (unreadOnly ? " AND read_at IS NULL" : "")
                + (before != null ? " AND id < :before" : "")
                + " ORDER BY id DESC LIMIT :limit";
        var spec = jdbc.sql(sql).param("user", userId).param("limit", limit);
        if (before != null) {
            spec = spec.param("before", before);
        }
        return spec.query(NotificationRepository::row).list();
    }

    Optional<NotificationRow> find(long id) {
        return jdbc.sql("SELECT * FROM ntf_notification WHERE id = ?").param(id).query(NotificationRepository::row).optional();
    }

    int unread(long userId) {
        return jdbc.sql("SELECT COUNT(*) FROM ntf_notification WHERE user_id = ? AND read_at IS NULL").param(userId)
                .query(Integer.class).single();
    }

    void setRead(long id, Instant readAt) {
        jdbc.sql("UPDATE ntf_notification SET read_at = ? WHERE id = ?").params(ts(readAt), id).update();
    }

    int readAll(long userId, Instant now) {
        return jdbc.sql("UPDATE ntf_notification SET read_at = ? WHERE user_id = ? AND read_at IS NULL")
                .params(ts(now), userId).update();
    }

    void delete(long id) {
        jdbc.sql("DELETE FROM ntf_notification WHERE id = ?").param(id).update();
    }

    int deleteRead(long userId) {
        return jdbc.sql("DELETE FROM ntf_notification WHERE user_id = ? AND read_at IS NOT NULL").param(userId).update();
    }

    /** The types the user set, true = on; a type without a row is on. */
    Map<String, Boolean> preferences(long userId) {
        return jdbc.sql("SELECT type, enabled FROM ntf_preference WHERE user_id = ?").param(userId)
                .query((rs, n) -> Map.entry(rs.getString(1), rs.getBoolean(2))).list().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    void setPreference(long userId, String type, boolean enabled) {
        jdbc.sql("DELETE FROM ntf_preference WHERE user_id = ? AND type = ?").params(userId, type).update();
        jdbc.sql("INSERT INTO ntf_preference (user_id, type, enabled) VALUES (?, ?, ?)").params(userId, type, enabled).update();
    }

    private static NotificationRow row(ResultSet rs, int n) throws SQLException {
        return new NotificationRow(rs.getLong("id"), rs.getLong("user_id"), rs.getString("type"),
                nullableLong(rs, "course_id"), nullableLong(rs, "actor_id"), rs.getString("params"), rs.getString("link"),
                instant(rs, "created_at"), instant(rs, "read_at"));
    }
}
