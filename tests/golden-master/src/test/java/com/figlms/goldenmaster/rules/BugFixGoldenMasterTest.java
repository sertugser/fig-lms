package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;

import java.util.List;
import java.util.Map;

import static com.figlms.goldenmaster.rules.Fig.outcome;

/**
 * The two Moodle bugs the new system fixes (docs/bugs/MDL-85503.md, docs/bugs/MDL-87490.md). The Moodle side is
 * moodle/bugfixes.php. Each scenario passes when Moodle's snapshot still shows the bug and the new system gives the
 * fixed result of {@link #fixes()}.
 *
 * <p>MDL-85503 is about the site setting "browse all courses" turned off, so this class needs the new system started
 * with {@code FIG_COURSE_BROWSE_ALL_COURSES=false}; run-all.sh restarts the backend that way for it. The scenario
 * checks the setting first and fails with a hint if it is on.
 */
@DisplayName("Golden master: bug fixes, Moodle vs new system")
class BugFixGoldenMasterTest extends RuleGoldenMasterTest {

    @Override
    String module() {
        return "bugfixes";
    }

    @Override
    String title() {
        return "Bug fixes (MDL-85503, MDL-87490)";
    }

    @Override
    String srsFile() {
        return null;
    }

    @Override
    Map<String, Object> fixes() {
        return Map.of(
                // REQ-CRS-10: the student finds the category and the enrolled course, and only that course.
                "REQ-CRS-10-bugfix", Map.of(
                        "student", Map.of("categoryShown", true, "enrolledCourseShown", true, "otherCourseShown", false),
                        "admin", Map.of("categoryShown", true, "enrolledCourseShown", true, "otherCourseShown", true)),
                // REQ-ASG-08: the same attempt 0 is a draft again, the student can edit it, and its file is still there.
                "REQ-ASG-08-bugfix", Map.of("attempt", 0, "status", "draft", "canEdit", true, "filesInCurrentAttempt", 1));
    }

    /** What the category view shows {@code user} of {@code category}: the category, and which of the two courses. */
    private static Map<String, Object> view(Fig fig, String user, long category, String mine, String other) {
        for (JsonNode c : fig.ok(fig.as(user, "GET", "/api/course/categories", null), "Category view")) {
            if (c.path("id").asLong() == category) {
                List<String> courses = Fig.texts(c.path("courses"), "shortname");
                return outcome("categoryShown", true, "enrolledCourseShown", courses.contains(mine),
                        "otherCourseShown", courses.contains(other));
            }
        }
        return outcome("categoryShown", false, "enrolledCourseShown", false, "otherCourseShown", false);
    }

    @Override
    void scenarios(Map<String, Scenario> s) {
        s.put("REQ-CRS-10-bugfix", fig -> {
            String loner = fig.user("gmnobody");
            if (fig.ok(fig.as(loner, "GET", "/api/course/categories", null), "Category view").size() > 0) {
                throw new IllegalStateException("A user without enrolments sees categories, so browsing all courses is on."
                        + " Start the new system with FIG_COURSE_BROWSE_ALL_COURSES=false (run-all.sh does).");
            }
            long category = fig.category("Golden bug category " + fig.name("c"), Map.of());
            String mine = fig.course("GMBUG1", Map.of("categoryId", category));
            String other = fig.course("GMBUG1B", Map.of("categoryId", category));
            String u = fig.user("gmstudent");
            fig.enrol(u, mine);
            return outcome("student", view(fig, u, category, mine, other),
                    "admin", view(fig, Fig.ADMIN, category, mine, other));
        });
        s.put("REQ-ASG-08-bugfix", fig -> {
            AssignmentRulesGoldenMasterTest.A a = new AssignmentRulesGoldenMasterTest.A(fig, "GMBUG2", Map.of(
                    "submissionDrafts", true, "requireStatement", true, "onlineTextEnabled", false, "fileEnabled", true,
                    "maxFiles", 1, "maxAttempts", -1, "reopenMethod", "AUTOMATIC"));
            String u = a.student("gmstudent");
            String t = a.teacher("editingteacher");
            if (!a.save(u, 1) || !a.submit(u, true)) {
                throw new IllegalStateException("The student could not submit");
            }
            fig.ok(fig.as(t, "POST", "/api/assignment/assignments/" + a.id + "/submissions/" + u + "/revert-to-draft", null),
                    "Reverting to draft");
            JsonNode status = a.statusAsStudent(u);
            return outcome("attempt", status.path("attemptNumber").asInt(), "status", status.path("status").asText().toLowerCase(),
                    "canEdit", status.path("canEdit").asBoolean(), "filesInCurrentAttempt", status.path("files").size());
        });
    }
}
