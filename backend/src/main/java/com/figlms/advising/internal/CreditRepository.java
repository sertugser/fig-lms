package com.figlms.advising.internal;

import static com.figlms.Sql.instant;
import static com.figlms.Sql.nullableLong;
import static com.figlms.Sql.ts;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.OptionalLong;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The {@code adv_*} tables of V9: credits, approval settings, advisors and approval requests. */
@Repository
class CreditRepository {

    enum Status { PENDING, APPROVED, REJECTED }

    record RequestRow(long id, long studentId, long courseId, Status status, Instant requestedAt, Instant decidedAt,
            Long decidedBy, String note) {
    }

    private final JdbcClient jdbc;

    CreditRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---- credits (REQ-ADV-11)

    OptionalInt credits(long courseId) {
        return jdbc.sql("SELECT credits FROM adv_course_credit WHERE course_id = ?").param(courseId).query(Integer.class)
                .optional().map(OptionalInt::of).orElse(OptionalInt.empty());
    }

    Map<Long, Integer> allCredits() {
        return jdbc.sql("SELECT course_id, credits FROM adv_course_credit").query((rs, n) -> Map.entry(rs.getLong(1), rs.getInt(2)))
                .list().stream().collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    void setCredits(long courseId, int credits) {
        if (jdbc.sql("UPDATE adv_course_credit SET credits = ? WHERE course_id = ?").params(credits, courseId).update() == 0) {
            jdbc.sql("INSERT INTO adv_course_credit (course_id, credits) VALUES (?, ?)").params(courseId, credits).update();
        }
    }

    // ---- approval settings and advisors (REQ-ADV-10)

    boolean approvalRequired(long courseId) {
        return jdbc.sql("SELECT COUNT(*) FROM adv_approval_required WHERE course_id = ?").param(courseId)
                .query(Integer.class).single() > 0;
    }

    void setApprovalRequired(long courseId, boolean required) {
        jdbc.sql("DELETE FROM adv_approval_required WHERE course_id = ?").param(courseId).update();
        if (required) {
            jdbc.sql("INSERT INTO adv_approval_required (course_id) VALUES (?)").param(courseId).update();
        }
    }

    Optional<Long> advisorOf(long studentId) {
        return jdbc.sql("SELECT advisor_id FROM adv_advisor WHERE student_id = ?").param(studentId).query(Long.class).optional();
    }

    List<Long> studentsOf(long advisorId) {
        return jdbc.sql("SELECT student_id FROM adv_advisor WHERE advisor_id = ? ORDER BY student_id").param(advisorId)
                .query(Long.class).list();
    }

    /** One row of {@code adv_advisor}; {@code assignedAt} and {@code assignedBy} are null for the sample data. */
    record AdvisorRow(long studentId, long advisorId, Instant assignedAt, Long assignedBy) {
    }

    List<AdvisorRow> advisorRows() {
        return jdbc.sql("SELECT * FROM adv_advisor ORDER BY student_id").query((rs, n) -> new AdvisorRow(
                rs.getLong("student_id"), rs.getLong("advisor_id"), instant(rs, "assigned_at"),
                nullableLong(rs, "assigned_by"))).list();
    }

    /** Sets (or replaces) the advisor of a student (REQ-ADV-12). */
    void setAdvisor(long studentId, long advisorId, Instant now, long assignedBy) {
        int changed = jdbc.sql("UPDATE adv_advisor SET advisor_id = ?, assigned_at = ?, assigned_by = ? WHERE student_id = ?")
                .params(advisorId, ts(now), assignedBy, studentId).update();
        if (changed == 0) {
            jdbc.sql("INSERT INTO adv_advisor (student_id, advisor_id, assigned_at, assigned_by) VALUES (?, ?, ?, ?)")
                    .params(studentId, advisorId, ts(now), assignedBy).update();
        }
    }

    /** Removes the advisor of a student; false when they had none. */
    boolean removeAdvisor(long studentId) {
        return jdbc.sql("DELETE FROM adv_advisor WHERE student_id = ?").param(studentId).update() == 1;
    }

    // ---- approval requests

    Optional<RequestRow> request(long id) {
        return jdbc.sql("SELECT * FROM adv_approval_request WHERE id = ?").param(id).query(CreditRepository::request).optional();
    }

    Optional<RequestRow> request(long studentId, long courseId) {
        return jdbc.sql("SELECT * FROM adv_approval_request WHERE student_id = ? AND course_id = ?").params(studentId, courseId)
                .query(CreditRepository::request).optional();
    }

    List<RequestRow> requestsOfStudents(List<Long> studentIds) {
        if (studentIds.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("SELECT * FROM adv_approval_request WHERE student_id IN (:ids) ORDER BY id").param("ids", studentIds)
                .query(CreditRepository::request).list();
    }

    /**
     * Opens a request, reusing a rejected one. Returns empty when a pending or approved request exists (also one
     * written by a parallel call in the meantime).
     */
    OptionalLong openRequest(long studentId, long courseId, Instant now) {
        Optional<RequestRow> existing = request(studentId, courseId);
        if (existing.isPresent()) {
            int reopened = jdbc.sql("UPDATE adv_approval_request SET status = 'PENDING', requested_at = ?, decided_at = NULL, decided_by = NULL, note = NULL WHERE id = ? AND status = 'REJECTED'")
                    .params(ts(now), existing.get().id()).update();
            return reopened == 1 ? OptionalLong.of(existing.get().id()) : OptionalLong.empty();
        }
        try {
            jdbc.sql("INSERT INTO adv_approval_request (student_id, course_id, status, requested_at) VALUES (?, ?, 'PENDING', ?)")
                    .params(studentId, courseId, ts(now)).update();
        } catch (DuplicateKeyException e) {
            return OptionalLong.empty();
        }
        return OptionalLong.of(request(studentId, courseId).orElseThrow().id());
    }


    /** Decides a pending request; false when it was no longer pending (decided by someone else in the meantime). */
    boolean decide(long id, Status status, long decidedBy, String note, Instant now) {
        return jdbc.sql("UPDATE adv_approval_request SET status = ?, decided_at = ?, decided_by = ?, note = ? WHERE id = ? AND status = 'PENDING'")
                .params(status.name(), ts(now), decidedBy, note, id).update() == 1;
    }

    private static RequestRow request(ResultSet rs, int n) throws SQLException {
        return new RequestRow(rs.getLong("id"), rs.getLong("student_id"), rs.getLong("course_id"),
                Status.valueOf(rs.getString("status")), instant(rs, "requested_at"), instant(rs, "decided_at"),
                nullableLong(rs, "decided_by"), rs.getString("note"));
    }
}
