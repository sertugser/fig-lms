package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.figlms.goldenmaster.FigBackendClient.FilePart;
import com.figlms.goldenmaster.FigBackendClient.Response;
import org.junit.jupiter.api.DisplayName;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static com.figlms.goldenmaster.rules.Fig.outcome;
import static com.figlms.goldenmaster.rules.Fig.permitted;
import static com.figlms.goldenmaster.rules.Fig.accepted;
import static com.figlms.goldenmaster.rules.Fig.time;

/** Assignment (REQ-ASG-01..07, docs/srs/modules/assignment.md). The Moodle side is moodle/assignment.php. */
@DisplayName("Golden master: assignment rules, Moodle vs new system")
class AssignmentRulesGoldenMasterTest extends RuleGoldenMasterTest {

    private static final Duration HOUR = Duration.ofHours(1);
    private static final Duration DAY = Duration.ofDays(1);
    /** "No date", as Moodle's 0. */
    private static final String NONE = Instant.EPOCH.toString();

    @Override
    String module() {
        return "assignment";
    }

    @Override
    String title() {
        return "Assignment (REQ-ASG-01..07)";
    }

    private static Instant now() {
        return Instant.now();
    }

    /** One assignment and the calls on it, as the fig_* helpers of moodle/assignment.php. */
    static final class A {
        final Fig fig;
        final String course;
        final long id;
        final long gradeItem;

        A(Fig fig, String base, Map<String, Object> settings) {
            this.fig = fig;
            course = fig.course(base);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("name", "Golden assignment");
            body.put("maxGrade", 100);
            body.put("allowSubmissionsFrom", time(now().minus(HOUR)));
            body.put("dueDate", time(now().plus(DAY)));
            body.put("cutoffDate", time(now().plus(DAY.multipliedBy(2))));
            body.put("submissionDrafts", false);
            body.put("requireStatement", false);
            body.put("onlineTextEnabled", true);
            body.put("fileEnabled", false);
            body.put("maxFiles", 1);
            body.put("maxAttempts", 1);
            body.put("reopenMethod", "MANUAL");
            body.putAll(settings);
            JsonNode created = fig.ok(fig.admin("POST", "/api/assignment/courses/" + course + "/assignments", body),
                    "Creating the assignment");
            id = created.path("id").asLong();
            gradeItem = created.path("gradeItemId").asLong();
        }

        String student(String base) {
            String u = fig.user(base);
            fig.enrol(u, course);
            return u;
        }

        String teacher(String role) {
            String t = fig.user("gm" + role);
            fig.enrol(t, course, role);
            return t;
        }

        /** Saves online text, or {@code files} files when not null. */
        boolean save(String user, Integer files) {
            Map<String, String> fields = new LinkedHashMap<>();
            List<FilePart> parts = new ArrayList<>();
            if (files == null) {
                fields.put("onlineText", "Golden text");
            } else {
                for (int i = 1; i <= files; i++) {
                    parts.add(new FilePart("files", "golden" + i + ".txt", ("golden file " + i).getBytes(StandardCharsets.UTF_8)));
                }
            }
            return accepted(fig.api.multipart("/api/assignment/assignments/" + id + "/submission", fields, parts, user,
                    fig.password(user)));
        }

        boolean save(String user) {
            return save(user, null);
        }

        boolean submit(String user, boolean accept) {
            return accepted(fig.as(user, "POST", "/api/assignment/assignments/" + id + "/submission/submit",
                    Map.of("acceptStatement", accept)));
        }

        JsonNode statusAsStudent(String user) {
            return fig.ok(fig.as(user, "GET", "/api/assignment/assignments/" + id + "/submission", null), "Status");
        }

        JsonNode statusOf(String user) {
            return fig.ok(fig.admin("GET", "/api/assignment/assignments/" + id + "/submissions/" + user, null), "Status");
        }

        void extension(String user, Instant until) {
            fig.ok(fig.admin("PUT", "/api/assignment/assignments/" + id + "/extensions/" + user,
                    Map.of("extensionDueDate", time(until))), "Extension");
        }

        int latestAttempt(String user) {
            return statusOf(user).path("attemptNumber").asInt();
        }

        /** Grades; the latest attempt afterwards, or false when refused. */
        Object grade(String grader, String user, double grade, boolean addAttempt, Integer attempt) {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("grade", grade);
            body.put("addAttempt", addAttempt);
            if (attempt != null) {
                body.put("attemptNumber", attempt);
            }
            Response r = fig.as(grader, "PUT", "/api/assignment/assignments/" + id + "/submissions/" + user + "/grade", body);
            return accepted(r) ? latestAttempt(user) : false;
        }

        Map<String, Object> addAttempt(String grader, String user) {
            Response r = fig.as(grader, "POST", "/api/assignment/assignments/" + id + "/submissions/" + user + "/attempts", null);
            if (!accepted(r)) {
                return outcome("granted", false);
            }
            JsonNode s = statusOf(user);
            return outcome("granted", true, "attempt", s.path("attemptNumber").asInt(),
                    "status", s.path("status").asText().toLowerCase());
        }

        int files(String user) {
            return statusOf(user).path("files").size();
        }
    }

    private static Map<String, Object> m(Object... pairs) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            out.put((String) pairs[i], pairs[i + 1]);
        }
        return out;
    }

    private static Map<String, Object> fileOnly(int maxFiles) {
        return m("onlineTextEnabled", false, "fileEnabled", true, "maxFiles", maxFiles);
    }

    @Override
    void scenarios(Map<String, Scenario> s) {
        // REQ-ASG-01 submission window
        s.put("REQ-ASG-01-normal", fig -> {
            A a = new A(fig, "GMWIN1", Map.of());
            return outcome("saved", a.save(a.student("gmstudent")));
        });
        s.put("REQ-ASG-01-boundary", fig -> {
            A before = new A(fig, "GMWIN2A", m("allowSubmissionsFrom", time(now().plus(HOUR)), "dueDate", time(now().plus(DAY))));
            Map<String, Object> closed = m("dueDate", time(now().minus(HOUR.multipliedBy(2))), "cutoffDate",
                    time(now().minus(HOUR)), "allowSubmissionsFrom", time(now().minus(DAY)));
            A shut = new A(fig, "GMWIN2B", closed);
            A extended = new A(fig, "GMWIN2C", closed);
            A noCutoff = new A(fig, "GMWIN2D", m("dueDate", time(now().minus(HOUR)), "cutoffDate", NONE,
                    "allowSubmissionsFrom", time(now().minus(DAY))));
            String u = extended.student("gmextended");
            extended.extension(u, now().plus(DAY));
            return outcome("beforeOpening", before.save(before.student("gmbefore")),
                    "afterCutoff", shut.save(shut.student("gmclosed")),
                    "afterCutoffWithLaterExtension", extended.save(u),
                    "noCutoffAfterDue", noCutoff.save(noCutoff.student("gmnocutoff")));
        });
        s.put("REQ-ASG-01-invalid", fig -> {
            String c = fig.course("GMWIN3");
            Instant t = now();
            return outcome("dueEqualsOpening", datesAccepted(fig, c, t, t, null),
                    "cutoffBeforeDue", datesAccepted(fig, c, t, t.plus(DAY), t.plus(HOUR)),
                    "valid", datesAccepted(fig, c, t, t.plus(DAY), t.plus(DAY)));
        });
        s.put("REQ-ASG-01-unauthorized", fig -> {
            A a = new A(fig, "GMWIN4", Map.of());
            String u = a.student("gmstudent");
            return outcome("allowed", permitted(fig.as(u, "PUT", "/api/assignment/assignments/" + a.id + "/extensions/" + u,
                    Map.of("extensionDueDate", time(now().plus(DAY.multipliedBy(3)))))));
        });

        // REQ-ASG-02 due date and lateness
        s.put("REQ-ASG-02-normal", fig -> lateness(fig, "GMLATE1", m("dueDate", time(now().plus(HOUR))), false));
        s.put("REQ-ASG-02-boundary", fig -> lateness(fig, "GMLATE2", m("dueDate", time(now().minus(HOUR)),
                "allowSubmissionsFrom", time(now().minus(DAY))), false));
        s.put("REQ-ASG-02-invalid", fig -> lateness(fig, "GMLATE3", m("dueDate", time(now().minus(HOUR)),
                "allowSubmissionsFrom", time(now().minus(DAY))), true));
        s.put("REQ-ASG-02-unauthorized", fig -> {
            A a = new A(fig, "GMLATE4", Map.of());
            String u = a.student("gmstudent");
            String other = a.student("gmother");
            a.save(other);
            return outcome("allowed", permitted(fig.as(u, "GET", "/api/assignment/assignments/" + a.id + "/submissions/"
                    + other, null)));
        });

        // REQ-ASG-03 student eligibility and locks
        s.put("REQ-ASG-03-normal", fig -> {
            A a = new A(fig, "GMELIG1", m("submissionDrafts", true));
            String u = a.student("gmstudent");
            a.save(u);
            return outcome("savedAgain", a.save(u));
        });
        s.put("REQ-ASG-03-boundary", fig -> {
            A a = new A(fig, "GMELIG2", m("submissionDrafts", true));
            String locked = a.student("gmlocked");
            fig.ok(fig.admin("PUT", "/api/assignment/assignments/" + a.id + "/locks/" + locked, Map.of("locked", true)), "Lock");
            String gradeLocked = a.student("gmgradelocked");
            fig.ok(fig.admin("PUT", "/api/assignment/assignments/" + a.id + "/submissions/" + gradeLocked + "/grade",
                    Map.of("grade", 50)), "Grade");
            fig.ok(fig.admin("PUT", "/api/grading/items/" + a.gradeItem + "/grades/" + gradeLocked + "/flags",
                    Map.of("hidden", false, "locked", true)), "Locking the gradebook grade");
            return outcome("assignmentLock", a.save(locked), "gradebookLock", a.save(gradeLocked));
        });
        s.put("REQ-ASG-03-invalid", fig -> {
            A a = new A(fig, "GMELIG3", m("submissionDrafts", true));
            String u = a.student("gmstudent");
            a.save(u);
            a.submit(u, false);
            return outcome("editAfterSubmit", a.save(u));
        });
        s.put("REQ-ASG-03-unauthorized", fig -> {
            A a = new A(fig, "GMELIG4", Map.of());
            return outcome("saved", a.save(fig.user("gmoutsider")));
        });

        // REQ-ASG-04 draft and final submission
        s.put("REQ-ASG-04-normal", fig -> {
            A a = new A(fig, "GMDRAFT1", m("submissionDrafts", true));
            String u = a.student("gmstudent");
            a.save(u);
            JsonNode st = a.statusAsStudent(u);
            return outcome("status", st.path("status").asText().toLowerCase(), "canEdit", st.path("canEdit").asBoolean());
        });
        s.put("REQ-ASG-04-boundary", fig -> {
            A a = new A(fig, "GMDRAFT2", m("submissionDrafts", false));
            String u = a.student("gmstudent");
            a.save(u);
            return outcome("status", a.statusAsStudent(u).path("status").asText().toLowerCase());
        });
        s.put("REQ-ASG-04-invalid", fig -> {
            A a = new A(fig, "GMDRAFT3", m("submissionDrafts", true, "requireStatement", true));
            String u = a.student("gmstudent");
            a.save(u);
            boolean without = a.submit(u, false);
            boolean with = a.submit(u, true);
            return outcome("withoutStatement", without, "withStatement", with,
                    "status", a.statusAsStudent(u).path("status").asText().toLowerCase(), "editAfter", a.save(u));
        });
        s.put("REQ-ASG-04-unauthorized", fig -> {
            A a = new A(fig, "GMDRAFT4", Map.of());
            return outcome("saved", a.save(a.teacher("editingteacher")));
        });

        // REQ-ASG-05 file submissions
        s.put("REQ-ASG-05-normal", fig -> {
            A a = new A(fig, "GMFILE1", fileOnly(1));
            String u = a.student("gmstudent");
            return outcome("saved", a.save(u, 1), "files", a.files(u));
        });
        s.put("REQ-ASG-05-boundary", fig -> {
            A a = new A(fig, "GMFILE2", fileOnly(2));
            String two = a.student("gmtwo");
            String three = a.student("gmthree");
            a.save(two, 2);
            a.save(three, 3);
            return outcome("twoFiles", a.files(two), "moreThanTheLimitStored", a.files(three) > 2);
        });
        s.put("REQ-ASG-05-invalid", fig -> {
            A a = new A(fig, "GMFILE3", fileOnly(1));
            String u = a.student("gmstudent");
            return outcome("saved", a.save(u, 0), "files", a.files(u));
        });
        s.put("REQ-ASG-05-unauthorized", fig -> {
            A a = new A(fig, "GMFILE4", Map.of());
            String u = a.student("gmstudent");
            return outcome("allowed", permitted(fig.as(u, "PUT", "/api/assignment/assignments/" + a.id, Map.of("maxFiles", 5))));
        });

        // REQ-ASG-06 attempt limit
        s.put("REQ-ASG-06-normal", fig -> {
            A a = new A(fig, "GMATT1", m("maxAttempts", 2));
            String u = a.student("gmstudent");
            String t = a.teacher("editingteacher");
            a.save(u);
            return outcome("second", a.addAttempt(t, u), "third", a.addAttempt(t, u).get("granted"));
        });
        s.put("REQ-ASG-06-boundary", fig -> {
            A a = new A(fig, "GMATT2", m("maxAttempts", -1));
            String u = a.student("gmstudent");
            String t = a.teacher("editingteacher");
            a.save(u);
            a.addAttempt(t, u);
            a.save(u);
            return a.addAttempt(t, u);
        });
        s.put("REQ-ASG-06-invalid", fig -> {
            A a = new A(fig, "GMATT3", m("maxAttempts", 2));
            String t = a.teacher("editingteacher");
            return a.addAttempt(t, a.student("gmstudent"));
        });
        s.put("REQ-ASG-06-unauthorized", fig -> {
            A a = new A(fig, "GMATT4", m("maxAttempts", 2));
            String u = a.student("gmstudent");
            String other = a.student("gmother");
            a.save(other);
            return a.addAttempt(u, other);
        });

        // REQ-ASG-07 reopening after grading
        s.put("REQ-ASG-07-normal", fig -> {
            A a = new A(fig, "GMREO1", m("maxAttempts", 3));
            String t = a.teacher("editingteacher");
            String off = a.student("gmoff");
            String on = a.student("gmon");
            a.save(off);
            a.save(on);
            return outcome("optionOff", a.grade(t, off, 40, false, null), "optionOn", a.grade(t, on, 40, true, null));
        });
        s.put("REQ-ASG-07-boundary", fig -> {
            A a = new A(fig, "GMREO2", m("maxAttempts", 3, "reopenMethod", "AUTOMATIC"));
            String t = a.teacher("editingteacher");
            String u = a.student("gmstudent");
            a.save(u);
            Object after = a.grade(t, u, 80, false, null);
            return outcome("afterGrading", after, "afterRegradingAttempt0", a.grade(t, u, 90, false, 0));
        });
        s.put("REQ-ASG-07-invalid", fig -> {
            A a = new A(fig, "GMREO3", m("maxAttempts", 3, "gradePass", 50, "reopenMethod", "UNTIL_PASS"));
            String t = a.teacher("editingteacher");
            String fail = a.student("gmfail");
            String pass = a.student("gmpass");
            a.save(fail);
            a.save(pass);
            return outcome("failed", a.grade(t, fail, 40, false, null), "passed", a.grade(t, pass, 60, false, null));
        });
        s.put("REQ-ASG-07-unauthorized", fig -> {
            A a = new A(fig, "GMREO4", m("maxAttempts", 3));
            String u = a.student("gmstudent");
            String other = a.student("gmother");
            a.save(other);
            return outcome("graded", !Boolean.FALSE.equals(a.grade(u, other, 40, true, null)),
                    "latestAttempt", a.latestAttempt(other));
        });
    }

    private static boolean datesAccepted(Fig fig, String course, Instant from, Instant due, Instant cutoff) {
        Response r = fig.admin("POST", "/api/assignment/courses/" + course + "/assignments", m("name", "Golden",
                "allowSubmissionsFrom", time(from), "dueDate", time(due), "cutoffDate", cutoff == null ? NONE : time(cutoff)));
        return accepted(r);
    }

    private static Map<String, Object> lateness(Fig fig, String base, Map<String, Object> settings, boolean extension) {
        A a = new A(fig, base, settings);
        String u = a.student("gmstudent");
        if (extension) {
            a.extension(u, now().plus(DAY));
        }
        boolean saved = a.save(u);
        return outcome("saved", saved, "late", a.statusAsStudent(u).path("late").asBoolean());
    }
}
