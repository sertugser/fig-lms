package com.figlms.course.internal;

import static com.figlms.Sql.instant;
import static com.figlms.Sql.ts;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

/** The {@code crs_announcement} table (REQ-CRS-11). */
@Repository
class AnnouncementRepository {

    record Row(long id, long courseId, long authorId, String subject, String message, Instant postedAt) {
    }

    private static final String COLUMNS = "id, course_id, author_id, subject, message, posted_at";

    private final JdbcClient jdbc;

    AnnouncementRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    long insert(long courseId, long authorId, String subject, String message, Instant postedAt) {
        KeyHolder key = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO crs_announcement (course_id, author_id, subject, message, posted_at) VALUES (?, ?, ?, ?, ?)")
                .params(courseId, authorId, subject, message, ts(postedAt))
                .update(key, "id");
        return key.getKey().longValue();
    }

    /** The newest first; ties (same second) by id, so the order is stable. */
    List<Row> inCourses(Collection<Long> courseIds, int limit) {
        if (courseIds.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("SELECT " + COLUMNS + " FROM crs_announcement WHERE course_id IN (:ids)"
                        + " ORDER BY posted_at DESC, id DESC LIMIT :limit")
                .param("ids", courseIds)
                .param("limit", limit)
                .query((rs, n) -> new Row(rs.getLong("id"), rs.getLong("course_id"), rs.getLong("author_id"),
                        rs.getString("subject"), rs.getString("message"), instant(rs, "posted_at")))
                .list();
    }
}
