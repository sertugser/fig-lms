package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.figlms.goldenmaster.FigBackendClient.Response;
import org.junit.jupiter.api.DisplayName;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import static com.figlms.goldenmaster.rules.Fig.outcome;
import static com.figlms.goldenmaster.rules.Fig.permitted;
import static com.figlms.goldenmaster.rules.Fig.result;
import static com.figlms.goldenmaster.rules.Fig.accepted;
import static com.figlms.goldenmaster.rules.Fig.time;

/** Course and enrolment (REQ-CRS-01..08, -12..15, docs/srs/modules/course.md). The Moodle side is moodle/course.php. */
@DisplayName("Golden master: course and enrolment rules, Moodle vs new system")
class CourseRulesGoldenMasterTest extends RuleGoldenMasterTest {

    private static final Duration DAY = Duration.ofDays(1);

    @Override
    String module() {
        return "course";
    }

    @Override
    String title() {
        return "Course and enrolment (REQ-CRS-01..08, -12..15)";
    }

    @Override
    void scenarios(Map<String, Scenario> s) {
        // REQ-CRS-01 course identity
        s.put("REQ-CRS-01-normal", fig -> {
            long cat = fig.category("GM Engineering", Map.of());
            return result("created", fig.createCourse("GMVER1", Map.of("categoryId", cat)));
        });
        s.put("REQ-CRS-01-boundary", fig -> {
            long cat = fig.category("GM Engineering", Map.of());
            fig.course("GMCASE", Map.of("categoryId", cat));
            return outcome(
                    "lowerCaseNextToUpperCase", accepted(fig.createCourse("gmcase", Map.of("categoryId", cat))),
                    "firstEmptyIdnumber", accepted(fig.createCourse("GMNOID1", Map.of("categoryId", cat, "idnumber", ""))),
                    "secondEmptyIdnumber", accepted(fig.createCourse("GMNOID2", Map.of("categoryId", cat, "idnumber", ""))));
        });
        s.put("REQ-CRS-01-invalid", fig -> {
            long cat = fig.category("GM Engineering", Map.of());
            String idnumber = fig.name("GMDUPID");
            fig.course("GMDUP", Map.of("categoryId", cat, "idnumber", idnumber));
            return outcome(
                    "takenShortname", result("created", fig.createCourse("GMDUP", Map.of("categoryId", cat))),
                    "takenIdnumber", result("created", fig.createCourse("GMDUP2", Map.of("categoryId", cat, "idnumber", idnumber))),
                    "unknownCategory", result("created", fig.createCourse("GMDUP3", Map.of("categoryId", 999999))));
        });
        s.put("REQ-CRS-01-unauthorized", fig -> studentAndTeacherCreate(fig, "GMCRS1"));

        // REQ-CRS-02 course dates
        Instant midnight = Instant.now().truncatedTo(ChronoUnit.DAYS);
        s.put("REQ-CRS-02-normal", fig -> result("created", fig.createCourse("GMDATE1", Map.of())));
        s.put("REQ-CRS-02-boundary", fig -> result("created", fig.createCourse("GMDATE2",
                Map.of("startdate", time(midnight), "enddate", time(midnight)))));
        s.put("REQ-CRS-02-invalid", fig -> {
            Map<String, Object> noStart = new LinkedHashMap<>();
            noStart.put("startdate", null);
            noStart.put("enddate", time(midnight));
            return outcome(
                    "endBeforeStart", result("created", fig.createCourse("GMDATE3",
                            Map.of("startdate", time(midnight), "enddate", time(midnight.minusSeconds(1))))),
                    "endWithoutStart", result("created", fig.createCourse("GMDATE4", noStart)));
        });
        s.put("REQ-CRS-02-unauthorized", fig -> {
            String c = fig.course("GMDATE5");
            String teacher = fig.user("gmteacher");
            fig.enrol(teacher, c, "editingteacher");
            return outcome("allowed", permitted(createCourseAs(fig, teacher, "GMDATE5B")));
        });

        // REQ-CRS-03 what a new course gets
        s.put("REQ-CRS-03-normal", fig -> {
            long cat = fig.category("GM Engineering", Map.of());
            String c = fig.course("GMNEW1", Map.of("categoryId", cat));
            Map<String, Object> methods = new TreeMap<>();
            for (JsonNode m : fig.ok(fig.admin("GET", "/api/course/courses/" + c + "/enrolment-methods", null), "Methods")) {
                methods.put(m.path("method").asText().toLowerCase(), m.path("enabled").asBoolean());
            }
            return outcome("methods", methods);
        });
        s.put("REQ-CRS-03-boundary", fig -> visibleIn(fig, "GMNEW2", Map.of()));
        s.put("REQ-CRS-03-invalid", fig -> visibleIn(fig, "GMNEW3", Map.of("visible", true)));
        s.put("REQ-CRS-03-unauthorized", fig -> studentAndTeacherCreate(fig, "GMNEW4"));

        // REQ-CRS-04 categories
        s.put("REQ-CRS-04-normal", fig -> {
            long parent = fig.category("GM Parent", Map.of());
            JsonNode child = fig.ok(fig.createCategory("GM Child", Map.of("parentId", parent)), "Creating the child");
            return outcome("depth", child.path("depth").asInt(),
                    "pathIsParentThenChild", child.path("path").asText().equals("/" + parent + "/" + child.path("id").asLong()));
        });
        s.put("REQ-CRS-04-boundary", fig -> outcome(
                "name255", result("created", fig.createCategory("a".repeat(255), Map.of())),
                "name256", result("created", fig.createCategory("a".repeat(256), Map.of()))));
        s.put("REQ-CRS-04-invalid", fig -> {
            String idnumber = fig.name("GM-ENG");
            fig.category("GM Taken", Map.of("idnumber", idnumber));
            long parent = fig.category("GM Parent", Map.of());
            long child = fig.category("GM Child", Map.of("parentId", parent));
            return outcome(
                    "emptyName", result("created", fig.createCategory("", Map.of())),
                    "takenIdnumber", result("created", fig.createCategory("GM Other", Map.of("idnumber", idnumber))),
                    "moveUnderOwnChild", result("moved", fig.admin("PUT", "/api/course/categories/" + parent + "/parent",
                            Map.of("parentId", child))));
        });
        s.put("REQ-CRS-04-unauthorized", fig -> {
            long cat = fig.category("GM Engineering", Map.of());
            String c = fig.course("GMCAT1", Map.of("categoryId", cat));
            String teacher = fig.user("gmteacher");
            fig.enrol(teacher, c, "editingteacher");
            return outcome("allowed", permitted(fig.as(teacher, "POST", "/api/course/categories",
                    Map.of("name", "GM Teacher's", "parentId", cat))));
        });

        // REQ-CRS-05 enrolling a user
        s.put("REQ-CRS-05-normal", fig -> {
            String c = fig.course("GMENROL1");
            String u = fig.user("gmstudent");
            fig.enrol(u, c);
            JsonNode p = fig.participant(c, u);
            List<String> roles = new ArrayList<>();
            p.path("roles").forEach(r -> roles.add(moodleRole(r.asText())));
            return outcome("active", p.path("active").asBoolean(), "roles", roles);
        });
        s.put("REQ-CRS-05-boundary", fig -> {
            String c = fig.course("GMENROL2");
            String u = fig.user("gmstudent");
            fig.enrol(u, c);
            fig.enrol(u, c);
            int manual = 0;
            for (JsonNode e : fig.participant(c, u).path("enrolments")) {
                manual += e.path("method").asText().equals("MANUAL") ? 1 : 0;
            }
            return outcome("enrolments", manual);
        });
        s.put("REQ-CRS-05-invalid", fig -> {
            String u = fig.user("gmstudent");
            return outcome("enrolled", accepted(fig.admin("POST", "/api/course/courses/" + fig.name("GMNOCOURSE")
                    + "/enrolments", Map.of("username", u, "role", "STUDENT"))));
        });
        s.put("REQ-CRS-05-unauthorized", fig -> {
            String c = fig.course("GMENROL4");
            String student = fig.user("gmstudent");
            fig.enrol(student, c);
            return enrolAs(fig, student, fig.user("gmother"), c, "STUDENT");
        });

        // REQ-CRS-06 active enrolment
        s.put("REQ-CRS-06-normal", fig -> {
            String c = fig.course("GMACT1");
            String u = fig.user("gmstudent");
            fig.enrol(u, c, "student", Instant.now().minus(DAY), Instant.now().plus(DAY));
            return outcome("active", fig.active(c, u));
        });
        s.put("REQ-CRS-06-boundary", fig -> {
            String c = fig.course("GMACT2");
            String future = fig.user("gmfuture");
            String past = fig.user("gmpast");
            fig.enrol(future, c, "student", Instant.now().plus(DAY), null);
            fig.enrol(past, c, "student", Instant.now().minus(DAY.multipliedBy(2)), Instant.now().minus(DAY));
            return outcome("startsTomorrow", fig.active(c, future), "endedYesterday", fig.active(c, past));
        });
        s.put("REQ-CRS-06-invalid", fig -> {
            String c = fig.course("GMACT3");
            String u = fig.user("gmstudent");
            // The new system refuses to store such an enrolment (REQ-CRS-09); either way it gives no access.
            fig.admin("POST", "/api/course/courses/" + c + "/enrolments", Map.of("username", u, "role", "STUDENT",
                    "timeStart", time(Instant.now().plus(DAY)), "timeEnd", time(Instant.now().minus(DAY))));
            return outcome("active", fig.active(c, u));
        });
        s.put("REQ-CRS-06-unauthorized", fig -> {
            String c = fig.course("GMACT4");
            String suspended = fig.user("gmsuspended");
            fig.enrol(suspended, c);
            fig.suspendEnrolment(suspended, c);
            String self = fig.user("gmself");
            fig.selfEnrolment(c, Map.of());
            fig.ok(fig.enrolSelf(self, c, null), "Self enrolment");
            fig.ok(fig.admin("PUT", "/api/course/courses/" + c + "/self-enrolment", Map.of("enabled", false)), "Disabling");
            return outcome("suspended", fig.active(c, suspended), "methodDisabled", fig.active(c, self));
        });

        // REQ-CRS-07 teacher assignment
        s.put("REQ-CRS-07-normal", fig -> {
            String c = fig.course("GMTCH1");
            String teacher = fig.user("gmteacher");
            String student = fig.user("gmstudent");
            fig.enrol(teacher, c, "editingteacher");
            fig.enrol(student, c);
            JsonNode contacts = fig.ok(fig.admin("GET", "/api/course/courses/" + c, null), "Course").path("contacts");
            return outcome("teacherIsContact", contains(contacts, "Gmteacher Golden"),
                    "studentIsContact", contains(contacts, "Gmstudent Golden"));
        });
        s.put("REQ-CRS-07-boundary", fig -> {
            String c = fig.course("GMTCH2");
            String teacher = fig.user("gmteacher");
            fig.enrol(teacher, c, "editingteacher");
            List<String> roles = new ArrayList<>();
            fig.ok(fig.as(teacher, "GET", "/api/course/courses/" + c + "/assignable-roles", null), "Assignable roles")
                    .forEach(r -> roles.add(moodleRole(r.asText())));
            roles.sort(null);
            return outcome("assignable", roles);
        });
        s.put("REQ-CRS-07-invalid", fig -> {
            String c = fig.course("GMTCH3");
            String teacher = fig.user("gmteacher");
            fig.enrol(teacher, c, "editingteacher");
            return enrolAs(fig, teacher, fig.user("gmother"), c, "EDITING_TEACHER");
        });
        s.put("REQ-CRS-07-unauthorized", fig -> {
            String c = fig.course("GMTCH4");
            String student = fig.user("gmstudent");
            fig.enrol(student, c);
            return enrolAs(fig, student, fig.user("gmother"), c, "TEACHER");
        });

        // REQ-CRS-08 self enrolment
        s.put("REQ-CRS-08-normal", fig -> {
            String c = fig.course("GMSELF1");
            fig.selfEnrolment(c, Map.of("enrolPeriodSeconds", DAY.multipliedBy(30).toSeconds()));
            return selfEnrol(fig, fig.user("gmstudent"), c, null);
        });
        s.put("REQ-CRS-08-boundary", fig -> {
            String c = fig.course("GMSELF2");
            fig.selfEnrolment(c, Map.of("maxEnrolled", 2));
            fig.ok(fig.enrolSelf(fig.user("gmfirst"), c, null), "First self enrolment");
            return outcome("second", selfEnrol(fig, fig.user("gmsecond"), c, null),
                    "third", selfEnrol(fig, fig.user("gmthird"), c, null));
        });
        s.put("REQ-CRS-08-invalid", fig -> {
            Map<String, Object> results = new LinkedHashMap<>();
            String c = fig.course("GMSELF3A");
            fig.selfEnrolment(c, Map.of("enrolmentKey", "golden-key"));
            results.put("wrongKey", selfEnrol(fig, fig.user("gmkey"), c, "wrong"));
            c = fig.course("GMSELF3B");
            fig.selfEnrolment(c, Map.of("enrolStart", time(Instant.now().plus(DAY))));
            results.put("beforeStart", selfEnrol(fig, fig.user("gmearly"), c, null));
            c = fig.course("GMSELF3C");
            fig.selfEnrolment(c, Map.of("enrolEnd", time(Instant.now().minus(DAY))));
            results.put("afterEnd", selfEnrol(fig, fig.user("gmlate"), c, null));
            c = fig.course("GMSELF3D");
            fig.selfEnrolment(c, Map.of("allowNew", false));
            results.put("newEnrolmentsOff", selfEnrol(fig, fig.user("gmoff"), c, null));
            c = fig.course("GMSELF3E");
            fig.selfEnrolment(c, Map.of());
            String twice = fig.user("gmtwice");
            fig.ok(fig.enrolSelf(twice, c, null), "First self enrolment");
            results.put("alreadyEnrolled", selfEnrol(fig, twice, c, null));
            return results;
        });
        s.put("REQ-CRS-08-unauthorized", fig -> {
            String c = fig.course("GMSELF4");
            fig.selfEnrolment(c, Map.of());
            // The new system has no guest account: the guest is someone who is not logged in.
            Map<String, Object> body = new java.util.LinkedHashMap<>();
            body.put("key", null);
            return outcome("enrolled", permitted(fig.api.send("POST", "/api/course/courses/" + c + "/self-enrolment",
                    body, null, null)));
        });

        // REQ-CRS-12 the rest of the course settings form
        s.put("REQ-CRS-12-normal", fig -> settings(fig, fig.course("GMSET1", Map.of("options", Map.of("format", "WEEKS",
                "numSections", 3, "newsItems", 3, "lang", "en", "showActivityDates", false, "enableCompletion", false,
                "groupMode", "SEPARATE")))));
        s.put("REQ-CRS-12-boundary", fig -> outcome(
                "defaults", settings(fig, fig.course("GMSET2")),
                "none", settings(fig, fig.course("GMSET2B", Map.of("options", Map.of("newsItems", 0, "numSections", 0))))));
        s.put("REQ-CRS-12-invalid", fig -> {
            String taken = fig.course("GMSET3TAKEN");
            String c = fig.course("GMSET3");
            Instant today = Instant.now().truncatedTo(ChronoUnit.DAYS);
            return outcome(
                    "takenShortname", result("updated", fig.admin("PUT", "/api/course/courses/" + c, Map.of("shortname", taken))),
                    "endBeforeStart", result("updated", fig.admin("PUT", "/api/course/courses/" + c,
                            Map.of("startdate", time(today), "enddate", time(today.minus(DAY))))));
        });
        s.put("REQ-CRS-12-unauthorized", fig -> {
            String c = fig.course("GMSET4");
            String student = fig.user("gmstudent");
            String teacher = fig.user("gmteacher");
            fig.enrol(student, c);
            fig.enrol(teacher, c, "teacher");
            Map<String, Object> change = Map.of("fullname", "Changed");
            return outcome(
                    "student", permitted(fig.as(student, "PUT", "/api/course/courses/" + c, change)),
                    "nonEditingTeacher", permitted(fig.as(teacher, "PUT", "/api/course/courses/" + c, change)));
        });

        // REQ-CRS-13 course sections
        s.put("REQ-CRS-13-normal", fig -> {
            String c = fig.course("GMSEC1", Map.of("options", Map.of("numSections", 2)));
            fig.ok(fig.admin("PUT", "/api/course/courses/" + c + "/sections/1", Map.of("name", "Week one")), "Renaming a section");
            JsonNode sections = fig.ok(fig.admin("GET", "/api/course/courses/" + c + "/sections", null), "Sections");
            return outcome("sections", sections.size(), "name", sections.get(1).path("name").asText());
        });
        s.put("REQ-CRS-13-boundary", fig -> {
            String c = fig.course("GMSEC2", Map.of("options", Map.of("numSections", 2)));
            String student = fig.user("gmstudent");
            String teacher = fig.user("gmteacher");
            fig.enrol(student, c);
            fig.enrol(teacher, c, "editingteacher");
            fig.ok(fig.admin("PUT", "/api/course/courses/" + c + "/sections/1", Map.of("visible", false)), "Hiding a section");
            return outcome("studentSees", seesSection(fig, student, c, 1), "teacherSees", seesSection(fig, teacher, c, 1));
        });
        s.put("REQ-CRS-13-invalid", fig -> {
            String c = fig.course("GMSEC3", Map.of("options", Map.of("numSections", 2)));
            fig.assignment(c, Map.of("section", 2));
            return outcome("deleted", accepted(fig.admin("DELETE", "/api/course/courses/" + c + "/sections/2", null)));
        });
        s.put("REQ-CRS-13-unauthorized", fig -> {
            String c = fig.course("GMSEC4");
            String student = fig.user("gmstudent");
            String teacher = fig.user("gmteacher");
            fig.enrol(student, c);
            fig.enrol(teacher, c, "teacher");
            Map<String, Object> change = Map.of("name", "Mine");
            return outcome(
                    "student", permitted(fig.as(student, "PUT", "/api/course/courses/" + c + "/sections/1", change)),
                    "nonEditingTeacher", permitted(fig.as(teacher, "PUT", "/api/course/courses/" + c + "/sections/1", change)));
        });

        // REQ-CRS-14 groups
        s.put("REQ-CRS-14-normal", fig -> {
            String c = fig.course("GMGRP1");
            long group = group(fig, c, "GM Team");
            List<String> members = new ArrayList<>();
            for (String base : List.of("gmfirst", "gmsecond")) {
                String user = fig.user(base);
                fig.enrol(user, c);
                members.add(user);
            }
            return outcome("members", members(fig, c, group, members).path("members").size());
        });
        s.put("REQ-CRS-14-boundary", fig -> {
            String c = fig.course("GMGRP2", Map.of("options", Map.of("groupMode", "SEPARATE")));
            long a = group(fig, c, "GM A");
            long b = group(fig, c, "GM B");
            List<String> inA = new ArrayList<>();
            for (String base : List.of("gmone", "gmtwo")) {
                String student = fig.user(base);
                fig.enrol(student, c);
                inA.add(student);
            }
            String three = fig.user("gmthree");
            fig.enrol(three, c);
            members(fig, c, b, List.of(three));
            String teacher = fig.user("gmteacher");
            fig.enrol(teacher, c, "teacher");
            inA.add(teacher);
            members(fig, c, a, inA);
            String editing = fig.user("gmediting");
            fig.enrol(editing, c, "editingteacher");
            long assignment = fig.assignment(c, Map.of());
            String table = "/api/assignment/assignments/" + assignment + "/submissions";
            return outcome(
                    "nonEditingTeacherSees", fig.ok(fig.as(teacher, "GET", table, null), "Grading table").size(),
                    "editingTeacherSees", fig.ok(fig.as(editing, "GET", table, null), "Grading table").size());
        });
        s.put("REQ-CRS-14-invalid", fig -> {
            String c = fig.course("GMGRP3");
            long group = group(fig, c, "GM Team");
            String outsider = fig.user("gmoutsider");
            return outcome("added", accepted(fig.admin("PUT", "/api/course/courses/" + c + "/groups/" + group + "/members",
                    Map.of("usernames", List.of(outsider)))));
        });
        s.put("REQ-CRS-14-unauthorized", fig -> {
            String c = fig.course("GMGRP4");
            String student = fig.user("gmstudent");
            String teacher = fig.user("gmteacher");
            fig.enrol(student, c);
            fig.enrol(teacher, c, "teacher");
            Map<String, Object> group = Map.of("name", "GM Mine");
            return outcome(
                    "student", permitted(fig.as(student, "POST", "/api/course/courses/" + c + "/groups", group)),
                    "nonEditingTeacher", permitted(fig.as(teacher, "POST", "/api/course/courses/" + c + "/groups", group)));
        });

        // REQ-CRS-15 role names and tags
        s.put("REQ-CRS-15-normal", fig -> {
            String c = fig.course("GMROLE1", Map.of("options", Map.of("roleNames", Map.of("EDITING_TEACHER", "Instructor"))));
            fig.enrol(fig.user("gmteacher"), c, "editingteacher");
            String contact = fig.ok(fig.admin("GET", "/api/course/courses/" + c, null), "Course").path("contacts").get(0).asText();
            return outcome("contactRole", contact.substring(0, contact.indexOf(':')));
        });
        s.put("REQ-CRS-15-boundary", fig -> outcome("tags",
                tags(fig, fig.course("GMTAG2", Map.of("options", Map.of("tags", List.of("ai", "AI", " data ", " ")))))));
        s.put("REQ-CRS-15-invalid", fig -> outcome("lengths",
                tags(fig, fig.course("GMTAG3", Map.of("options", Map.of("tags", List.of("x".repeat(300))))))
                        .stream().map(String::length).toList()));
        s.put("REQ-CRS-15-unauthorized", fig -> {
            String c = fig.course("GMTAG4");
            String student = fig.user("gmstudent");
            fig.enrol(student, c);
            return outcome(
                    "renameRoles", permitted(fig.as(student, "PUT", "/api/course/courses/" + c,
                            Map.of("options", Map.of("roleNames", Map.of("STUDENT", "Learner"))))),
                    "tag", permitted(fig.as(student, "PUT", "/api/course/courses/" + c,
                            Map.of("options", Map.of("tags", List.of("mine"))))));
        });
    }

    /** The settings of REQ-CRS-12 as Moodle's side reports them (format in lower case, group mode as Moodle's number). */
    private static Map<String, Object> settings(Fig fig, String course) {
        JsonNode o = fig.ok(fig.admin("GET", "/api/course/courses/" + course, null), "Course").path("options");
        int sections = fig.ok(fig.admin("GET", "/api/course/courses/" + course + "/sections", null), "Sections").size();
        Map<String, Object> out = new TreeMap<>();
        out.put("format", o.path("format").asText().toLowerCase(java.util.Locale.ROOT));
        out.put("sections", sections - 1);
        out.put("newsItems", o.path("newsItems").asInt());
        out.put("lang", o.path("lang").isNull() ? "" : o.path("lang").asText());
        out.put("showActivityDates", o.path("showActivityDates").asBoolean());
        out.put("completion", o.path("enableCompletion").asBoolean());
        out.put("groupMode", List.of("NONE", "SEPARATE", "VISIBLE").indexOf(o.path("groupMode").asText()));
        return out;
    }

    private static boolean seesSection(Fig fig, String user, String course, int section) {
        for (JsonNode s : fig.ok(fig.as(user, "GET", "/api/course/courses/" + course + "/sections", null), "Sections")) {
            if (s.path("section").asInt() == section) {
                return true;
            }
        }
        return false;
    }

    private static long group(Fig fig, String course, String name) {
        return fig.ok(fig.admin("POST", "/api/course/courses/" + course + "/groups", Map.of("name", name)), "Creating a group")
                .path("id").asLong();
    }

    private static JsonNode members(Fig fig, String course, long group, List<String> usernames) {
        return fig.ok(fig.admin("PUT", "/api/course/courses/" + course + "/groups/" + group + "/members",
                Map.of("usernames", usernames)), "Setting group members");
    }

    /** The course's tags in lower case, sorted, as Moodle's side reports them. */
    private static List<String> tags(Fig fig, String course) {
        List<String> tags = new ArrayList<>();
        fig.ok(fig.admin("GET", "/api/course/courses/" + course, null), "Course").path("options").path("tags")
                .forEach(t -> tags.add(t.asText().toLowerCase(java.util.Locale.ROOT)));
        tags.sort(null);
        return tags;
    }

    private static Response createCourseAs(Fig fig, String user, String base) {
        return fig.as(user, "POST", "/api/course/courses", Map.of("fullname", "Golden " + base, "shortname",
                fig.name(base), "categoryId", fig.defaultCategory(), "startdate", time(Instant.now())));
    }

    private static Map<String, Object> studentAndTeacherCreate(Fig fig, String courseBase) {
        String c = fig.course(courseBase);
        String student = fig.user("gmstudent");
        String teacher = fig.user("gmteacher");
        fig.enrol(student, c);
        fig.enrol(teacher, c, "editingteacher");
        return outcome("student", permitted(createCourseAs(fig, student, courseBase + "S")),
                "teacher", permitted(createCourseAs(fig, teacher, courseBase + "T")));
    }

    /** Creates a course in a new hidden category and reports whether it is visible. */
    private static Map<String, Object> visibleIn(Fig fig, String base, Map<String, Object> extra) {
        long hidden = fig.category("GM Hidden", Map.of("visible", false));
        Map<String, Object> settings = new LinkedHashMap<>(extra);
        settings.put("categoryId", hidden);
        String c = fig.course(base, settings);
        return outcome("visible", fig.ok(fig.admin("GET", "/api/course/courses/" + c, null), "Course")
                .path("course").path("visible").asBoolean());
    }

    private static Map<String, Object> enrolAs(Fig fig, String caller, String user, String course, String role) {
        return result("enrolled", fig.as(caller, "POST", "/api/course/courses/" + course + "/enrolments",
                Map.of("username", user, "role", role)));
    }

    private static Map<String, Object> selfEnrol(Fig fig, String user, String course, String key) {
        Response response = fig.enrolSelf(user, course, key);
        if (!accepted(response)) {
            return result("enrolled", response);
        }
        JsonNode e = response.body();
        Object days = null;
        if (!e.path("timeEnd").isNull() && !e.path("timeEnd").isMissingNode()) {
            long seconds = Instant.parse(e.path("timeEnd").asText()).getEpochSecond()
                    - Instant.parse(e.path("timeStart").asText()).getEpochSecond();
            days = Math.round(seconds / 864.0) / 100.0;
        }
        return outcome("enrolled", true, "days", days);
    }

    private static boolean contains(JsonNode contacts, String fullName) {
        for (JsonNode contact : contacts) {
            if (contact.asText().endsWith(": " + fullName)) {
                return true;
            }
        }
        return false;
    }

    private static String moodleRole(String role) {
        return switch (role) {
            case "STUDENT" -> "student";
            case "TEACHER" -> "teacher";
            case "EDITING_TEACHER" -> "editingteacher";
            case "MANAGER" -> "manager";
            default -> "new:" + role;
        };
    }
}
