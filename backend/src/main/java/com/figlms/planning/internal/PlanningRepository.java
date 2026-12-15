package com.figlms.planning.internal;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The {@code pln_*} tables (V10, V19). */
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

    /** A student's plan settings as stored; {@code null} fields mean "not set". */
    record StoredSettings(Integer maxCreditsPerTerm, Integer terms, boolean spreadHardCourses, String goal) {
        static final StoredSettings NONE = new StoredSettings(null, null, true, "FINISH_EARLY");
    }

    StoredSettings settings(long userId) {
        return jdbc.sql("SELECT max_credits_per_term, plan_terms, spread_hard, goal FROM pln_preference WHERE user_id = ?")
                .param(userId).query((rs, n) -> new StoredSettings((Integer) rs.getObject(1), (Integer) rs.getObject(2),
                        rs.getBoolean(3), rs.getString(4)))
                .optional().orElse(StoredSettings.NONE);
    }

    void saveSettings(long userId, StoredSettings s) {
        if (jdbc.sql("UPDATE pln_preference SET max_credits_per_term = ?, plan_terms = ?, spread_hard = ?, goal = ? WHERE user_id = ?")
                .params(s.maxCreditsPerTerm(), s.terms(), s.spreadHardCourses(), s.goal(), userId).update() == 0) {
            jdbc.sql("INSERT INTO pln_preference (user_id, max_credits_per_term, plan_terms, spread_hard, goal) VALUES (?, ?, ?, ?, ?)")
                    .params(userId, s.maxCreditsPerTerm(), s.terms(), s.spreadHardCourses(), s.goal()).update();
        }
    }

    /** Terms the student keeps free, for example {@code 2027-FALL}, in order. */
    List<String> skippedTerms(long userId) {
        return jdbc.sql("SELECT term FROM pln_skipped_term WHERE user_id = ? ORDER BY term").param(userId)
                .query(String.class).list();
    }

    void setSkippedTerms(long userId, Set<String> terms) {
        jdbc.sql("DELETE FROM pln_skipped_term WHERE user_id = ?").param(userId).update();
        for (String term : terms) {
            jdbc.sql("INSERT INTO pln_skipped_term (user_id, term) VALUES (?, ?)").params(userId, term).update();
        }
    }

    /** Course code -> the term the student pinned it to. */
    Map<String, String> pins(long userId) {
        Map<String, String> pins = new TreeMap<>();
        jdbc.sql("SELECT code, term FROM pln_pin WHERE user_id = ?").param(userId).query((rs, n) -> {
            pins.put(rs.getString(1), rs.getString(2));
            return null;
        }).list();
        return pins;
    }

    void pin(long userId, String code, String term) {
        if (jdbc.sql("UPDATE pln_pin SET term = ? WHERE user_id = ? AND code = ?").params(term, userId, code).update() == 0) {
            jdbc.sql("INSERT INTO pln_pin (user_id, code, term) VALUES (?, ?, ?)").params(userId, code, term).update();
        }
    }

    void unpin(long userId, String code) {
        jdbc.sql("DELETE FROM pln_pin WHERE user_id = ? AND code = ?").params(userId, code).update();
    }

    // ---- REQ-PLN-16: editing the curriculum

    void insertCourse(CurriculumCourse c) {
        jdbc.sql("INSERT INTO pln_course (code, title, credits, offered, difficulty, course_id) VALUES (?, ?, ?, ?, ?, ?)")
                .params(c.code(), c.title(), c.credits(), c.offered(), c.difficulty(), c.courseId()).update();
        setPrerequisites(c.code(), c.prerequisites());
    }

    /** Changes everything but the code and the link to the course module. */
    void updateCourse(CurriculumCourse c) {
        jdbc.sql("UPDATE pln_course SET title = ?, credits = ?, offered = ?, difficulty = ? WHERE code = ?")
                .params(c.title(), c.credits(), c.offered(), c.difficulty(), c.code()).update();
        setPrerequisites(c.code(), c.prerequisites());
    }

    void deleteCourse(String code) {
        jdbc.sql("DELETE FROM pln_prerequisite WHERE code = ?").param(code).update();
        jdbc.sql("DELETE FROM pln_course WHERE code = ?").param(code).update();
    }

    private void setPrerequisites(String code, Set<String> prerequisites) {
        jdbc.sql("DELETE FROM pln_prerequisite WHERE code = ?").param(code).update();
        for (String p : new TreeSet<>(prerequisites)) {
            jdbc.sql("INSERT INTO pln_prerequisite (code, prerequisite_code) VALUES (?, ?)").params(code, p).update();
        }
    }
}
