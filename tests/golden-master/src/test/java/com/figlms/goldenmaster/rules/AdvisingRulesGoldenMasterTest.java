package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.figlms.goldenmaster.FigBackendClient.Response;
import org.junit.jupiter.api.DisplayName;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static com.figlms.goldenmaster.rules.Fig.outcome;
import static com.figlms.goldenmaster.rules.Fig.permitted;
import static com.figlms.goldenmaster.rules.Fig.accepted;

/**
 * Advising: access restrictions and course completion (REQ-ADV-01..08, docs/srs/modules/advising.md). The Moodle side
 * is moodle/advising.php; the restriction trees are the same JSON, with Moodle's course module id of P replaced by the
 * new system's activity key {@code assignment:<id>}.
 */
@DisplayName("Golden master: advising rules, Moodle vs new system")
class AdvisingRulesGoldenMasterTest extends RuleGoldenMasterTest {

    private static final long HOUR = 3600;

    @Override
    String module() {
        return "advising";
    }

    @Override
    String title() {
        return "Advising: restrictions and completion (REQ-ADV-01..08)";
    }

    /** A course with P (out of 100, pass 50, complete when graded) and students s85, s72, s40 (graded) and snone. */
    static final class Setup {
        final Fig fig;
        final String course;
        final long p;
        final long pItem;
        final Map<String, String> students = new LinkedHashMap<>();

        Setup(Fig fig, String base) {
            this.fig = fig;
            course = fig.course(base);
            JsonNode created = fig.ok(fig.admin("POST", "/api/assignment/courses/" + course + "/assignments", Map.of(
                    "name", "Golden P", "maxGrade", 100, "gradePass", 50, "completion", "GRADE")), "Creating P");
            p = created.path("id").asLong();
            pItem = created.path("gradeItemId").asLong();
            Map<String, Integer> grades = new LinkedHashMap<>();
            grades.put("s85", 85);
            grades.put("s72", 72);
            grades.put("s40", 40);
            grades.put("snone", null);
            grades.forEach((name, grade) -> {
                String u = fig.user("gm" + name);
                fig.enrol(u, course);
                if (grade != null) {
                    fig.ok(fig.admin("PUT", "/api/assignment/assignments/" + p + "/submissions/" + u + "/grade",
                            Map.of("grade", grade)), "Grading P");
                }
                students.put(name, u);
            });
        }

        String tree(String json) {
            return json.replace("\"{P}\"", "\"assignment:" + p + "\"").replace("\"{PITEM}\"", Long.toString(pItem));
        }

        /** R with the restriction; its id, or -1 if the new system refuses the restriction. */
        long restricted(String tree) {
            Response r = fig.admin("POST", "/api/assignment/courses/" + course + "/assignments",
                    Map.of("name", "Golden R", "availability", tree));
            if (r.status() == 400 && r.body().path("error").asText().equals("INVALID_AVAILABILITY")) {
                return -1;
            }
            return fig.ok(r, "Creating R").path("id").asLong();
        }

        Map<String, Object> view(String user, long r) {
            JsonNode listed = null;
            for (JsonNode a : fig.ok(fig.as(user, "GET", "/api/assignment/courses/" + course + "/assignments", null),
                    "Course page")) {
                if (a.path("id").asLong() == r) {
                    listed = a;
                }
            }
            boolean open = openDirectly(user, r);
            String text = listed == null || open ? "" : listed.path("availabilityInfo").asText("");
            return outcome("open", open, "shown", listed != null, "text", text);
        }

        boolean openDirectly(String user, long r) {
            return permitted(fig.as(user, "GET", "/api/assignment/assignments/" + r, null));
        }

        Map<String, Object> open(long r, String... names) {
            Map<String, Object> out = new LinkedHashMap<>();
            for (String name : names) {
                out.put(name, view(students.get(name), r).get("open"));
            }
            return out;
        }
    }

    private static String completion(int e) {
        return "{\"op\":\"&\",\"showc\":[true],\"c\":[{\"type\":\"completion\",\"cm\":\"{P}\",\"e\":" + e + "}]}";
    }

    private static String grade(String limit, int value) {
        return "{\"op\":\"&\",\"showc\":[true],\"c\":[{\"type\":\"grade\",\"id\":\"{PITEM}\",\"" + limit + "\":" + value + "}]}";
    }

    private static String date(String op, String d, long t) {
        String show = op.equals("&") ? "\"showc\":[true]" : "\"show\":true";
        return "{\"op\":\"" + op + "\"," + show + ",\"c\":[{\"type\":\"date\",\"d\":\"" + d + "\",\"t\":" + t + "}]}";
    }

    private static long now() {
        return Instant.now().getEpochSecond();
    }

    /** A course with completion criteria: "self", "course:<shortname>", "role:<ROLE>". */
    private static String completionCourse(Fig fig, String base, String overall, String... criteria) {
        String c = fig.course(base);
        List<Map<String, Object>> list = new ArrayList<>();
        for (String criterion : criteria) {
            String[] parts = criterion.split(":", 2);
            Map<String, Object> entry = new LinkedHashMap<>();
            switch (parts[0]) {
                case "self" -> entry.put("type", "SELF");
                case "course" -> {
                    entry.put("type", "COURSE");
                    entry.put("otherCourse", parts[1]);
                }
                case "role" -> {
                    entry.put("type", "ROLE");
                    entry.put("role", parts[1]);
                }
                default -> throw new IllegalArgumentException(criterion);
            }
            list.add(entry);
        }
        fig.ok(fig.admin("PUT", "/api/advising/courses/" + c + "/completion-criteria",
                Map.of("overall", overall, "criteria", list)), "Completion criteria");
        return c;
    }

    private static JsonNode status(Fig fig, String course, String user) {
        return fig.ok(fig.admin("GET", "/api/advising/courses/" + course + "/completion/" + user, null), "Completion");
    }

    private static void selfComplete(Fig fig, String user, String course) {
        fig.ok(fig.as(user, "POST", "/api/advising/courses/" + course + "/completion/self", null), "Self completion");
    }

    @Override
    void scenarios(Map<String, Scenario> s) {
        // REQ-ADV-01 restriction tree
        s.put("REQ-ADV-01-normal", fig -> {
            Setup x = new Setup(fig, "GMTREE1");
            long r = x.restricted(x.tree("{\"op\":\"&\",\"showc\":[true,true],\"c\":[{\"type\":\"completion\",\"cm\":\"{P}\","
                    + "\"e\":1},{\"type\":\"date\",\"d\":\">=\",\"t\":" + (now() - 24 * HOUR) + "}]}"));
            return x.open(r, "s85", "s40");
        });
        s.put("REQ-ADV-01-boundary", fig -> {
            Setup x = new Setup(fig, "GMTREE2");
            long or = x.restricted(x.tree("{\"op\":\"|\",\"show\":true,\"c\":[{\"type\":\"grade\",\"id\":\"{PITEM}\",\"min\":80},"
                    + "{\"type\":\"completion\",\"cm\":\"{P}\",\"e\":0}]}"));
            long not = x.restricted(x.tree("{\"op\":\"!&\",\"show\":true,\"c\":[{\"type\":\"completion\",\"cm\":\"{P}\",\"e\":1}]}"));
            return outcome("or", x.open(or, "s85", "s72", "s40"), "notComplete", x.open(not, "s85", "snone"));
        });
        s.put("REQ-ADV-01-invalid", fig -> outcome("rejected",
                new Setup(fig, "GMTREE3").restricted("{\"op\":\"xor\",\"show\":true,\"c\":[]}") < 0));
        s.put("REQ-ADV-01-unauthorized", fig -> {
            Setup x = new Setup(fig, "GMTREE4");
            long r = x.restricted(x.tree(completion(1)));
            return outcome("opened", x.openDirectly(x.students.get("s40"), r));
        });

        // REQ-ADV-02 activity completion condition
        s.put("REQ-ADV-02-normal", fig -> {
            Setup x = new Setup(fig, "GMCOMP1");
            long complete = x.restricted(x.tree(completion(1)));
            long failed = x.restricted(x.tree(completion(3)));
            return outcome("complete", x.open(complete, "s85"), "completeAndFailed", x.open(failed, "s40", "s85"));
        });
        s.put("REQ-ADV-02-boundary", fig -> {
            Setup x = new Setup(fig, "GMCOMP2");
            return x.open(x.restricted(x.tree(completion(1))), "s40", "snone");
        });
        s.put("REQ-ADV-02-invalid", fig -> {
            Setup x = new Setup(fig, "GMCOMP3");
            long missing = x.restricted("{\"op\":\"&\",\"showc\":[true],\"c\":[{\"type\":\"completion\",\"cm\":\"assignment:999999\",\"e\":1}]}");
            long not = x.restricted("{\"op\":\"!&\",\"show\":true,\"c\":[{\"type\":\"completion\",\"cm\":\"assignment:999999\",\"e\":1}]}");
            return outcome("missing", x.open(missing, "s85"), "notMissing", x.open(not, "s85"));
        });
        s.put("REQ-ADV-02-unauthorized", fig -> {
            Setup x = new Setup(fig, "GMCOMP4");
            String other = fig.course("GMCOMP4B");
            long q = fig.assignment(other, Map.of("name", "Golden Q"));
            long r = x.restricted("{\"op\":\"&\",\"showc\":[true],\"c\":[{\"type\":\"completion\",\"cm\":\"assignment:" + q
                    + "\",\"e\":0}]}");
            return x.open(r, "snone");
        });

        // REQ-ADV-03 date condition
        s.put("REQ-ADV-03-normal", fig -> {
            Setup x = new Setup(fig, "GMDATE1");
            return outcome("from", x.open(x.restricted(date("&", ">=", now() - HOUR)), "snone"),
                    "until", x.open(x.restricted(date("&", "<", now() + HOUR)), "snone"));
        });
        s.put("REQ-ADV-03-boundary", fig -> {
            Setup x = new Setup(fig, "GMDATE2");
            return outcome("from", x.open(x.restricted(date("&", ">=", now() + HOUR)), "snone"),
                    "until", x.open(x.restricted(date("&", "<", now() - HOUR)), "snone"),
                    "notFrom", x.open(x.restricted(date("!&", ">=", now() + HOUR)), "snone"));
        });
        s.put("REQ-ADV-03-invalid", fig -> outcome("rejected",
                new Setup(fig, "GMDATE3").restricted(date("&", "<=", now())) < 0));
        s.put("REQ-ADV-03-unauthorized", fig -> {
            Setup x = new Setup(fig, "GMDATE4");
            return outcome("opened", x.openDirectly(x.students.get("snone"), x.restricted(date("&", ">=", now() + HOUR))));
        });

        // REQ-ADV-04 grade condition
        s.put("REQ-ADV-04-normal", fig -> {
            Setup x = new Setup(fig, "GMGRD1");
            return outcome("atLeast72", x.open(x.restricted(x.tree(grade("min", 72))), "s85"),
                    "below72", x.open(x.restricted(x.tree(grade("max", 72))), "s40"));
        });
        s.put("REQ-ADV-04-boundary", fig -> {
            Setup x = new Setup(fig, "GMGRD2");
            return outcome("atLeast72", x.open(x.restricted(x.tree(grade("min", 72))), "s72"),
                    "below72", x.open(x.restricted(x.tree(grade("max", 72))), "s72"));
        });
        s.put("REQ-ADV-04-invalid", fig -> {
            Setup x = new Setup(fig, "GMGRD3");
            return x.open(x.restricted(x.tree(grade("min", 0))), "snone");
        });
        s.put("REQ-ADV-04-unauthorized", fig -> {
            Setup x = new Setup(fig, "GMGRD4");
            return outcome("opened", x.openDirectly(x.students.get("s72"), x.restricted(x.tree(grade("min", 80)))));
        });

        // REQ-ADV-05 course completion
        s.put("REQ-ADV-05-normal", fig -> {
            String a = completionCourse(fig, "GMCCA1", "ALL", "self");
            String b = completionCourse(fig, "GMCCB1", "ALL", "course:" + a);
            String done = fig.user("gmdone");
            String notDone = fig.user("gmnotdone");
            for (String c : List.of(a, b)) {
                fig.enrol(done, c);
                fig.enrol(notDone, c);
            }
            selfComplete(fig, done, a);
            return outcome("completedA", status(fig, b, done).path("complete").asBoolean(),
                    "didNotCompleteA", status(fig, b, notDone).path("complete").asBoolean());
        });
        s.put("REQ-ADV-05-boundary", fig -> {
            String a = completionCourse(fig, "GMCCA2", "ALL", "self");
            String all = completionCourse(fig, "GMCCALL2", "ALL", "course:" + a, "role:EDITING_TEACHER");
            String any = completionCourse(fig, "GMCCANY2", "ANY", "course:" + a, "role:EDITING_TEACHER");
            String u = fig.user("gmstudent");
            for (String c : List.of(a, all, any)) {
                fig.enrol(u, c);
            }
            selfComplete(fig, u, a);
            return outcome("all", status(fig, all, u).path("complete").asBoolean(),
                    "any", status(fig, any, u).path("complete").asBoolean());
        });
        s.put("REQ-ADV-05-invalid", fig -> {
            String c = fig.course("GMCC3");
            String u = fig.user("gmstudent");
            fig.enrol(u, c);
            JsonNode st = status(fig, c, u);
            return outcome("tracked", st.path("tracked").asBoolean(), "complete", st.path("complete").asBoolean());
        });
        s.put("REQ-ADV-05-unauthorized", fig -> {
            String c = completionCourse(fig, "GMCC4", "ALL", "role:EDITING_TEACHER");
            String u = fig.user("gmstudent");
            fig.enrol(u, c);
            String other = fig.user("gmother");
            fig.enrol(other, c);
            return outcome("allowed", permitted(fig.as(u, "POST", "/api/advising/courses/" + c + "/completion/" + other
                    + "/mark", null)));
        });

        // REQ-ADV-06 what the student sees
        s.put("REQ-ADV-06-normal", fig -> {
            Setup x = new Setup(fig, "GMSEE1");
            return x.view(x.students.get("s40"), x.restricted(x.tree(completion(1))));
        });
        s.put("REQ-ADV-06-boundary", fig -> {
            Setup x = new Setup(fig, "GMSEE2");
            long r = x.restricted(x.tree("{\"op\":\"|\",\"show\":true,\"c\":[{\"type\":\"completion\",\"cm\":\"{P}\",\"e\":1},"
                    + "{\"type\":\"grade\",\"id\":\"{PITEM}\",\"min\":80}]}"));
            Map<String, Object> view = x.view(x.students.get("s40"), r);
            String text = (String) view.get("text");
            String heading = "Not available unless any of:";
            return outcome("open", view.get("open"), "shown", view.get("shown"),
                    "heading", text.substring(0, Math.min(text.length(), heading.length())));
        });
        s.put("REQ-ADV-06-invalid", fig -> {
            Setup x = new Setup(fig, "GMSEE3");
            long r = x.restricted(x.tree("{\"op\":\"&\",\"showc\":[true,false],\"c\":[{\"type\":\"grade\",\"id\":\"{PITEM}\","
                    + "\"min\":0},{\"type\":\"completion\",\"cm\":\"{P}\",\"e\":1}]}"));
            return x.view(x.students.get("s40"), r);
        });
        s.put("REQ-ADV-06-unauthorized", fig -> {
            Setup x = new Setup(fig, "GMSEE4");
            long r = x.restricted(x.tree(completion(1).replace("\"showc\":[true]", "\"showc\":[false]")));
            return outcome("opened", x.openDirectly(x.students.get("s40"), r));
        });

        // REQ-ADV-07 who may bypass restrictions
        String hidden = completion(1).replace("\"showc\":[true]", "\"showc\":[false]");
        s.put("REQ-ADV-07-normal", fig -> {
            Setup x = new Setup(fig, "GMBYP1");
            long r = x.restricted(x.tree(hidden));
            String t = fig.user("gmteacher");
            fig.enrol(t, x.course, "teacher");
            return outcome("opened", x.openDirectly(t, r));
        });
        s.put("REQ-ADV-07-boundary", fig -> {
            Setup x = new Setup(fig, "GMBYP2");
            long r = x.restricted(x.tree(hidden));
            Map<String, Object> out = new LinkedHashMap<>();
            for (String role : List.of("editingteacher", "manager")) {
                String u = fig.user("gm" + role);
                fig.enrol(u, x.course, role);
                out.put(role, x.openDirectly(u, r));
            }
            return out;
        });
        s.put("REQ-ADV-07-invalid", fig -> {
            Setup x = new Setup(fig, "GMBYP3");
            long r = x.restricted(x.tree(hidden));
            String t = fig.user("gmteacher");
            fig.enrol(t, fig.course("GMBYP3B"), "editingteacher");
            return outcome("opened", x.openDirectly(t, r));
        });
        s.put("REQ-ADV-07-unauthorized", fig -> {
            Setup x = new Setup(fig, "GMBYP4");
            // Without the capability the student gets the restriction: refused for the item P does not open for them.
            return outcome("allowed", x.openDirectly(x.students.get("s40"), x.restricted(x.tree(hidden))));
        });

        // REQ-ADV-08 completion of other courses affects only completion
        s.put("REQ-ADV-08-normal", fig -> {
            String a = completionCourse(fig, "GMOTHA1", "ALL", "self");
            String b = completionCourse(fig, "GMOTHB1", "ALL", "course:" + a);
            String u = fig.user("gmstudent");
            fig.enrol(u, a);
            fig.enrol(u, b);
            return outcome("active", fig.active(b, u));
        });
        s.put("REQ-ADV-08-boundary", fig -> {
            String a = completionCourse(fig, "GMOTHA2", "ALL", "self");
            String b = completionCourse(fig, "GMOTHB2", "ALL", "course:" + a);
            fig.selfEnrolment(b, Map.of());
            String u = fig.user("gmstudent");
            fig.enrol(u, a);
            return outcome("mayEnrol", accepted(fig.enrolSelf(u, b, null)));
        });
        s.put("REQ-ADV-08-invalid", fig -> outcome("rejected", new Setup(fig, "GMOTH3")
                .restricted("{\"op\":\"&\",\"showc\":[true],\"c\":[{\"type\":\"course\",\"id\":1}]}") < 0));
        s.put("REQ-ADV-08-unauthorized", fig -> {
            String a = completionCourse(fig, "GMOTHA4", "ALL", "self");
            String b = completionCourse(fig, "GMOTHB4", "ALL", "course:" + a);
            String u = fig.user("gmstudent");
            fig.enrol(u, a);
            selfComplete(fig, u, a);
            return outcome("access", permitted(fig.as(u, "GET", "/api/course/courses/" + b + "/access", null)));
        });
    }
}
