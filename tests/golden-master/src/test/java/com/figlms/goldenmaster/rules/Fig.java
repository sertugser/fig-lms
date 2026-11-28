package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.figlms.goldenmaster.FigBackendClient;
import com.figlms.goldenmaster.FigBackendClient.Response;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The new system's side of a scenario: the same helpers as {@code moodle/lib.php} (users, courses, enrolments), through
 * the new system's REST API. The new system keeps its data, so every scenario gets its own names: {@code fig.user("gmlogin")}
 * creates {@code gmlogin_<suffix>} and returns that name.
 */
final class Fig {

    /** The password of the users the scenarios create, the same as {@code FIG_PASSWORD} in moodle/lib.php. */
    static final String PASSWORD = "Golden-pass-12!";
    static final String ADMIN = "admin";

    private static final String RUN = Long.toString(System.currentTimeMillis() / 1000 % 100_000_000L, 36);
    private static final AtomicInteger SCENARIO = new AtomicInteger();

    final FigBackendClient api;
    private final String suffix;
    private final Map<String, String> passwords = new LinkedHashMap<>();

    Fig(FigBackendClient api) {
        this.api = api;
        this.suffix = RUN + Integer.toString(SCENARIO.incrementAndGet(), 36);
    }

    /** The name this scenario uses for {@code base}: unique per run and scenario. */
    String name(String base) {
        return base + "_" + suffix;
    }

    // ---- calls ----

    Response as(String username, String method, String path, Object body) {
        return api.send(method, path, body, username, password(username));
    }

    Response admin(String method, String path, Object body) {
        return as(ADMIN, method, path, body);
    }

    /** The call must succeed (2xx); returns its body. */
    JsonNode ok(Response response, String what) {
        if (response.status() / 100 != 2) {
            throw new IllegalStateException(what + " failed in the new system: " + response.status() + " " + response.body());
        }
        return response.body();
    }

    String password(String username) {
        return passwords.getOrDefault(username, api.samplePassword());
    }

    static boolean success(Response response) {
        return response.status() / 100 == 2;
    }

    /**
     * For a scenario where the new system may accept or refuse: {@code true} on 2xx, {@code false} on a refusal (401, 403,
     * or another 4xx that carries the new system's error code), and an error for anything else, so a crash or a request
     * the new system could not read cannot pass for a refusal.
     */
    static boolean accepted(Response response) {
        if (success(response)) {
            return true;
        }
        int status = response.status();
        if (status == 401 || status == 403
                || (status / 100 == 4 && response.body() != null && !response.body().path("error").asText("").isEmpty())) {
            return false;
        }
        throw new IllegalStateException("Expected success or a refusal with an error code, but the new system answered "
                + status + " " + response.body());
    }

    /**
     * For a permission scenario: {@code true} on 2xx, {@code false} on 401/403, and an error for any other answer, so a
     * refusal for another reason (a bad request, a missing course) cannot pass for a permission check.
     */
    static boolean permitted(Response response) {
        if (success(response)) {
            return true;
        }
        if (response.status() == 401 || response.status() == 403) {
            return false;
        }
        throw new IllegalStateException("Expected success or a refusal for lack of rights, but the new system answered "
                + response.status() + " " + response.body());
    }

    // ---- data ----

    String user(String base) {
        return user(base, false);
    }

    String user(String base, boolean suspended) {
        String username = name(base);
        ok(admin("POST", "/api/identity/users", Map.of("username", username, "password", PASSWORD, "firstname",
                Character.toUpperCase(base.charAt(0)) + base.substring(1), "lastname", "Golden", "email", username + "@example.com")), "Creating user " + username);
        passwords.put(username, PASSWORD);
        if (suspended) {
            ok(admin("PUT", "/api/identity/users/" + username + "/suspended", Map.of("suspended", true)), "Suspending");
        }
        return username;
    }

    private Long defaultCategory;

    long defaultCategory() {
        if (defaultCategory == null) {
            JsonNode categories = ok(admin("GET", "/api/course/categories", null), "Listing categories");
            defaultCategory = categories.get(0).path("id").asLong();
        }
        return defaultCategory;
    }

    /** A course like Moodle's generator makes it: started yesterday, no end date, visible. */
    String course(String base) {
        return course(base, Map.of());
    }

    String course(String base, Map<String, Object> extra) {
        ok(createCourse(base, extra), "Creating course " + name(base));
        return name(base);
    }

    /** Asks the new system to create course {@code name(base)}; {@code extra} overrides the defaults. */
    Response createCourse(String base, Map<String, Object> extra) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("fullname", "Golden " + base);
        body.put("shortname", name(base));
        body.put("categoryId", defaultCategory());
        body.put("startdate", time(Instant.now().minus(Duration.ofDays(1)).truncatedTo(ChronoUnit.DAYS)));
        body.putAll(extra);
        return admin("POST", "/api/course/courses", body);
    }

    /** Creates a category; {@code extra} may set idnumber, parentId, visible. Returns the new system's answer. */
    Response createCategory(String name, Map<String, Object> extra) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", name);
        body.putAll(extra);
        return admin("POST", "/api/course/categories", body);
    }

    long category(String name, Map<String, Object> extra) {
        return ok(createCategory(name, extra), "Creating category " + name).path("id").asLong();
    }

    /** The participant row of {@code username} in {@code course} (as the admin sees it), or a missing node. */
    JsonNode participant(String course, String username) {
        for (JsonNode p : ok(admin("GET", "/api/course/courses/" + course + "/participants", null), "Participants")) {
            if (p.path("username").asText().equals(username)) {
                return p;
            }
        }
        return com.fasterxml.jackson.databind.node.MissingNode.getInstance();
    }

    boolean active(String course, String username) {
        return participant(course, username).path("active").asBoolean(false);
    }

    /** Turns self enrolment of {@code course} on with {@code settings} (enrolmentKey, maxEnrolled, enrolStart, ...). */
    void selfEnrolment(String course, Map<String, Object> settings) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("enabled", true);
        body.putAll(settings);
        ok(admin("PUT", "/api/course/courses/" + course + "/self-enrolment", body), "Setting up self enrolment");
    }

    Response enrolSelf(String username, String course, String key) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("key", key);
        return as(username, "POST", "/api/course/courses/" + course + "/self-enrolment", body);
    }

    void enrol(String username, String course) {
        enrol(username, course, "student");
    }

    /** Manual enrolment with a Moodle role short name: student, teacher, editingteacher, manager. */
    void enrol(String username, String course, String role) {
        enrol(username, course, role, null, null);
    }

    void enrol(String username, String course, String role, Instant timeStart, Instant timeEnd) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("username", username);
        body.put("role", role(role));
        body.put("timeStart", time(timeStart));
        body.put("timeEnd", time(timeEnd));
        ok(admin("POST", "/api/course/courses/" + course + "/enrolments", body), "Enrolling " + username);
    }

    void suspendEnrolment(String username, String course) {
        ok(admin("PUT", "/api/course/courses/" + course + "/enrolments/" + username + "/suspended",
                Map.of("suspended", true)), "Suspending the enrolment of " + username);
    }

    boolean login(String username, String password) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("username", username);
        body.put("password", password);
        return api.send("POST", "/api/identity/login", body, null, null).status() == 200;
    }

    /** An assignment in {@code course} with the given settings (others: the new system's defaults). */
    long assignment(String course, Map<String, Object> settings) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", "Golden assignment");
        body.putAll(settings);
        return ok(admin("POST", "/api/assignment/courses/" + course + "/assignments", body), "Creating an assignment")
                .path("id").asLong();
    }

    /**
     * The new system's error codes and the Moodle error or string key each one stands for. A code that is not listed
     * stays as {@code new:<CODE>}, so it shows up as a difference instead of passing by accident.
     */
    private static final Map<String, String> MOODLE_CODES = Map.ofEntries(
            Map.entry("SHORTNAME_TAKEN", "shortnametaken"),
            Map.entry("COURSE_IDNUMBER_TAKEN", "courseidnumbertaken"),
            Map.entry("UNKNOWN_CATEGORY", "unknowncategory"),
            Map.entry("END_BEFORE_START", "enddatebeforestartdate"),
            Map.entry("NO_START_DATE_WITH_END_DATE", "nostartdatenoenddate"),
            Map.entry("CATEGORY_NAME_REQUIRED", "categorynamerequired"),
            Map.entry("CATEGORY_TOO_LONG", "categorytoolong"),
            Map.entry("CATEGORY_IDNUMBER_TAKEN", "categoryidnumbertaken"),
            Map.entry("CANNOT_MOVE_CATEGORY", "cannotmovecategory"),
            Map.entry("FORBIDDEN", "nopermissions"),
            Map.entry("ROLE_NOT_ASSIGNABLE", "wsusercannotassign"),
            Map.entry("ENROLMENT_INACTIVE", "canntenrol"),
            Map.entry("ENROLMENT_NOT_STARTED", "canntenrolearly"),
            Map.entry("ENROLMENT_ENDED", "canntenrollate"),
            Map.entry("MAX_ENROLLED", "maxenrolledreached"),
            Map.entry("WRONG_ENROLMENT_KEY", "passwordinvalid"),
            Map.entry("NO_PERMISSIONS", "nopermissions"),
            Map.entry("NO_PERMISSION_TO_VIEW_GRADES", "nopermissiontoviewgrades"));

    /** The Moodle error key for the new system's refusal {@code response}. */
    static String moodleCode(Response response) {
        String code = response.body().path("error").asText("");
        return MOODLE_CODES.getOrDefault(code, "new:" + (code.isEmpty() ? response.status() : code));
    }

    /** {@code {key: true}} on success, else {@code {key: false, error: <Moodle code>}}, as the Moodle helpers report it. */
    static Map<String, Object> result(String key, Response response) {
        return success(response) ? outcome(key, true) : outcome(key, false, "error", moodleCode(response));
    }

    static String role(String moodleRole) {
        return switch (moodleRole) {
            case "student" -> "STUDENT";
            case "teacher" -> "TEACHER";
            case "editingteacher" -> "EDITING_TEACHER";
            case "manager" -> "MANAGER";
            default -> throw new IllegalArgumentException("Unknown role " + moodleRole);
        };
    }

    static String time(Instant instant) {
        return instant == null ? null : instant.toString();
    }

    static Map<String, Object> outcome(Object... keyValues) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < keyValues.length; i += 2) {
            out.put((String) keyValues[i], keyValues[i + 1]);
        }
        return out;
    }

    static List<String> texts(JsonNode array, String field) {
        return java.util.stream.StreamSupport.stream(array.spliterator(), false).map(n -> n.path(field).asText()).toList();
    }
}
