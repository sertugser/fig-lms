package com.figlms.planning.internal;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The {@code pln_*} tables (V10). */
@Repository
class PlanningRepository {

    private final JdbcClient jdbc;

    PlanningRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** The whole curriculum, ordered by code. */
    List<CurriculumCourse> curriculum() {
        Map<String, Set<String>> prerequisites = new HashMap<>();
        jdbc.sql("SELECT code, prerequisite_code FROM pln_prerequisite").query((rs, n) -> {
            prerequisites.computeIfAbsent(rs.getString(1), k -> new TreeSet<>()).add(rs.getString(2));
            return null;
        }).list();
        Map<String, CurriculumCourse> courses = new LinkedHashMap<>();
        jdbc.sql("SELECT code, title, credits, offered, difficulty, course_id FROM pln_course ORDER BY code")
                .query((rs, n) -> {
                    long courseId = rs.getLong("course_id");
                    Long id = rs.wasNull() ? null : courseId;
                    String code = rs.getString("code");
                    return new CurriculumCourse(code, rs.getString("title"), rs.getInt("credits"), rs.getString("offered"),
                            rs.getInt("difficulty"), id, Set.copyOf(prerequisites.getOrDefault(code, Set.of())));
                }).list().forEach(c -> courses.put(c.code(), c));
        return List.copyOf(courses.values());
    }

    /** The student's preferred most credits per term, or empty when they set none. */
    Optional<Integer> preferredMaxCredits(long userId) {
        List<Integer> values = jdbc.sql("SELECT max_credits_per_term FROM pln_preference WHERE user_id = ? AND max_credits_per_term IS NOT NULL")
                .param(userId).query(Integer.class).list();
        return values.stream().findFirst();
    }

    void setPreferredMaxCredits(long userId, Integer maxCredits) {
        if (jdbc.sql("UPDATE pln_preference SET max_credits_per_term = ? WHERE user_id = ?").params(maxCredits, userId).update() == 0) {
            jdbc.sql("INSERT INTO pln_preference (user_id, max_credits_per_term) VALUES (?, ?)").params(userId, maxCredits).update();
        }
    }
}
