package com.figlms.goldenmaster.rules;

import org.junit.jupiter.api.DisplayName;

import java.util.Map;

import static com.figlms.goldenmaster.rules.Fig.PASSWORD;
import static com.figlms.goldenmaster.rules.Fig.outcome;
import static com.figlms.goldenmaster.rules.Fig.permitted;

/** Identity (REQ-IDN-01..07, docs/srs/modules/identity.md). The Moodle side is moodle/identity.php. */
@DisplayName("Golden master: identity rules, Moodle vs new system")
class IdentityRulesGoldenMasterTest extends RuleGoldenMasterTest {

    private static final String WRONG = "Wrong-pass-12!";

    @Override
    String module() {
        return "identity";
    }

    @Override
    String title() {
        return "Identity (REQ-IDN-01..07)";
    }

    @Override
    void scenarios(Map<String, Scenario> s) {
        // REQ-IDN-01 login
        s.put("REQ-IDN-01-normal", fig -> outcome("login", fig.login(fig.user("gmlogin"), PASSWORD)));
        s.put("REQ-IDN-01-boundary", fig -> outcome("login", fig.login(fig.user("gmsuspended", true), PASSWORD)));
        s.put("REQ-IDN-01-invalid", fig -> outcome("login", fig.login(fig.user("gmwrong"), WRONG)));
        s.put("REQ-IDN-01-unauthorized", fig -> outcome("login", fig.login(fig.name("gmnobody"), PASSWORD)));

        // REQ-IDN-02 project roles
        s.put("REQ-IDN-02-normal", fig -> {
            String c = fig.course("GMROLE1");
            String u = fig.user("gmteacher");
            fig.enrol(u, c, "editingteacher");
            return viewAllGrades(fig, u, c);
        });
        s.put("REQ-IDN-02-boundary", fig -> viewAllGrades(fig, Fig.ADMIN, fig.course("GMROLE2")));
        s.put("REQ-IDN-02-invalid", fig -> {
            String c = fig.course("GMROLE3");
            String other = fig.course("GMROLE3B");
            String u = fig.user("gmteacher");
            fig.enrol(u, other, "editingteacher");
            return viewAllGrades(fig, u, c);
        });
        s.put("REQ-IDN-02-unauthorized", fig -> {
            String c = fig.course("GMROLE4");
            String u = fig.user("gmstudent");
            fig.enrol(u, c, "student");
            return viewAllGrades(fig, u, c);
        });

        // REQ-IDN-03 course access
        s.put("REQ-IDN-03-normal", fig -> {
            String c = fig.course("GMACC1");
            String u = fig.user("gmstudent");
            fig.enrol(u, c);
            return access(fig, u, c);
        });
        s.put("REQ-IDN-03-boundary", fig -> {
            String c = fig.course("GMACC2");
            String u = fig.user("gmstudent");
            fig.enrol(u, c);
            fig.suspendEnrolment(u, c);
            return access(fig, u, c);
        });
        s.put("REQ-IDN-03-invalid", fig -> access(fig, fig.user("gmstudent"), fig.course("GMACC3")));
        s.put("REQ-IDN-03-unauthorized", fig -> {
            String c = fig.course("GMACC4");
            String other = fig.course("GMACC4B");
            String u = fig.user("gmstudent");
            fig.enrol(u, c);
            return access(fig, u, other);
        });

        // REQ-IDN-04 capabilities per action
        s.put("REQ-IDN-04-normal", fig -> createActivity(fig, "editingteacher", "GMCAP1"));
        s.put("REQ-IDN-04-boundary", fig -> grade(fig, "editingteacher", "GMCAP2"));
        s.put("REQ-IDN-04-invalid", fig -> grade(fig, "student", "GMCAP3"));
        s.put("REQ-IDN-04-unauthorized", fig -> createActivity(fig, "student", "GMCAP4"));

        // REQ-IDN-05 manual enrolment
        s.put("REQ-IDN-05-normal", fig -> {
            String c = fig.course("GMENR1");
            String u = fig.user("gmteacher");
            fig.enrol(u, c, "editingteacher");
            return enrolOther(fig, u, c);
        });
        s.put("REQ-IDN-05-boundary", fig -> {
            String c = fig.course("GMENR2");
            String u = fig.user("gmteacher");
            fig.enrol(u, c, "teacher");
            return enrolOther(fig, u, c);
        });
        s.put("REQ-IDN-05-invalid", fig -> {
            String c = fig.course("GMENR3");
            String other = fig.course("GMENR3B");
            String u = fig.user("gmteacher");
            fig.enrol(u, other, "editingteacher");
            return enrolOther(fig, u, c);
        });
        s.put("REQ-IDN-05-unauthorized", fig -> {
            String c = fig.course("GMENR4");
            String u = fig.user("gmstudent");
            fig.enrol(u, c);
            return enrolOther(fig, u, c);
        });

        // REQ-IDN-06 lockout (the new system's defaults: 5 failures in 15 minutes lock for 15 minutes)
        s.put("REQ-IDN-06-normal", fig -> {
            String u = fig.user("gmlocked");
            failLogins(fig, u, 5);
            return outcome("login", fig.login(u, PASSWORD));
        });
        s.put("REQ-IDN-06-boundary", fig -> {
            String u = fig.user("gmalmost");
            failLogins(fig, u, 4);
            return outcome("login", fig.login(u, PASSWORD));
        });
        s.put("REQ-IDN-06-invalid", fig -> {
            String u = fig.user("gmreset");
            failLogins(fig, u, 4);
            fig.login(u, PASSWORD);
            failLogins(fig, u, 4);
            return outcome("login", fig.login(u, PASSWORD));
        });
        s.put("REQ-IDN-06-unauthorized", fig -> {
            String victim = fig.user("gmvictim");
            String other = fig.user("gmother");
            failLogins(fig, victim, 5);
            return outcome("login", fig.login(other, PASSWORD));
        });

        // REQ-IDN-07 password policy (the new system's defaults)
        s.put("REQ-IDN-07-normal", fig -> policy(fig, "Golden-pass1"));
        s.put("REQ-IDN-07-boundary", fig -> policy(fig, "Golden-pas1"));
        s.put("REQ-IDN-07-invalid", fig -> policy(fig, "Goldenpassword12"));
        s.put("REQ-IDN-07-unauthorized", fig -> {
            String u = fig.user("gmstudent");
            String name = fig.name("gmcreated");
            return outcome("allowed", permitted(fig.as(u, "POST", "/api/identity/users", Map.of("username", name,
                    "password", PASSWORD, "firstname", "Created", "lastname", "Golden", "email", name + "@example.com"))));
        });
    }

    private static Map<String, Object> viewAllGrades(Fig fig, String user, String course) {
        return outcome("allowed", permitted(fig.as(user, "GET", "/api/grading/courses/" + course + "/report", null)));
    }

    private static Map<String, Object> access(Fig fig, String user, String course) {
        return outcome("access", permitted(fig.as(user, "GET", "/api/course/courses/" + course + "/access", null)));
    }

    private static Map<String, Object> createActivity(Fig fig, String role, String courseName) {
        String c = fig.course(courseName);
        String u = fig.user(role.equals("student") ? "gmstudent" : "gmteacher");
        fig.enrol(u, c, role);
        return outcome("allowed", permitted(fig.as(u, "POST", "/api/assignment/courses/" + c + "/assignments",
                Map.of("name", "Golden activity"))));
    }

    /** Grades another student's submission of an assignment of the course. */
    private static Map<String, Object> grade(Fig fig, String role, String courseName) {
        String c = fig.course(courseName);
        String u = fig.user(role.equals("student") ? "gmstudent" : "gmteacher");
        fig.enrol(u, c, role);
        String graded = fig.user("gmgraded");
        fig.enrol(graded, c);
        long assignment = fig.assignment(c, Map.of());
        return outcome("allowed", permitted(fig.as(u, "PUT", "/api/assignment/assignments/" + assignment
                + "/submissions/" + graded + "/grade", Map.of("grade", 50))));
    }

    private static Map<String, Object> enrolOther(Fig fig, String caller, String course) {
        String other = fig.user("gmenrolled");
        return outcome("allowed", permitted(fig.as(caller, "POST", "/api/course/courses/" + course + "/enrolments",
                Map.of("username", other, "role", "STUDENT"))));
    }

    private static void failLogins(Fig fig, String user, int times) {
        for (int i = 0; i < times; i++) {
            fig.login(user, WRONG);
        }
    }

    /** Whether the new system accepts {@code password} for a new account. */
    private static Map<String, Object> policy(Fig fig, String password) {
        String name = fig.name("gmpolicy");
        var response = fig.admin("POST", "/api/identity/users", Map.of("username", name, "password", password,
                "firstname", "Policy", "lastname", "Golden", "email", name + "@example.com"));
        if (response.status() != 201 && !response.body().path("error").asText().equals("PASSWORD_POLICY")) {
            throw new IllegalStateException("Unexpected answer " + response.status() + " " + response.body());
        }
        return outcome("accepted", response.status() == 201);
    }
}
