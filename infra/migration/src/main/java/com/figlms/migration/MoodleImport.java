package com.figlms.migration;

import static com.figlms.migration.Db.blankToNull;
import static com.figlms.migration.Db.time;
import static com.figlms.migration.Target.cols;

import java.time.Instant;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Copies the data of the six modules from a Moodle 5.3.1 database into the new system's database. The mapping of
 * every table and column, and the reasons for what is left out, are in {@code infra/migration/MAPPING.md}.
 *
 * <p>Moodle is only read. The new system's database is written in one transaction: either everything is migrated
 * or nothing. Running it again updates what changed in Moodle and adds nothing twice. It never deletes rows of the
 * new system, so data that exists only there (credits, advisors, prerequisites, the curriculum) stays.
 */
final class MoodleImport {

    /** Moodle's roles, by short name, as the new system names them. */
    private static final Map<String, String> ROLES = Map.of("student", "STUDENT", "teacher", "TEACHER",
            "editingteacher", "EDITING_TEACHER", "manager", "MANAGER");

    /** Moodle's grade aggregation constants (lib/grade/constants.php) the new system supports (REQ-GRD-01). */
    private static final Map<Integer, String> AGGREGATIONS = Map.of(0, "MEAN", 10, "WEIGHTED_MEAN", 2, "MEDIAN",
            4, "MIN", 6, "MAX");

    /** Moodle's course completion criterion types (completion/criteria/completion_criteria.php). */
    private static final Map<Integer, String> CRITERIA = Map.of(1, "SELF", 2, "DATE", 4, "ACTIVITY", 6, "GRADE",
            7, "ROLE", 8, "COURSE");

    private final Db moodle;
    private final Target fig;
    private final Db db;
    private final Report report;
    private final String p;

    private final Map<Long, Long> users = new HashMap<>();
    private final Map<Long, Long> categories = new HashMap<>();
    private final Map<Long, Long> courses = new HashMap<>();
    private final Map<Long, Long> enrolMethods = new HashMap<>();
    private final Map<Long, Long> gradeCategories = new HashMap<>();
    private final Map<Long, String> gradeCategoryAggregation = new HashMap<>();
    private final Map<Long, Long> gradeCategoryParent = new HashMap<>();
    private final Map<Long, Long> gradeItems = new HashMap<>();
    private final Map<Long, Long> assignments = new HashMap<>();
    /** Moodle course module id of an assignment → activity key of the new system. */
    private final Map<Long, String> activityKeys = new HashMap<>();
    private final Map<Long, Long> criteria = new HashMap<>();
    private final Map<Long, String> roleNames = new HashMap<>();
    private Long migrationUser;

    MoodleImport(Db moodle, Db fig, Report report, String tablePrefix) {
        this.moodle = moodle;
        this.db = fig;
        this.fig = new Target(fig, report);
        this.report = report;
        this.p = tablePrefix;
    }

    void run() {
        moodle.query("SELECT id, shortname FROM " + p + "role").forEach(r -> roleNames.put(r.lng("id"), r.str("shortname")));
        users();
        categories();
        courses();
        enrolMethods();
        userEnrolments();
        roleAssignments();
        gradeCategories();
        assignments();
        gradeItems();
        grades();
        submissions();
        assignmentGrades();
        overrides();
        userFlags();
        activities();
        activityCompletions();
        completionCriteria();
        completionAggregation();
        courseCompletions();
        criterionMarks();
        files();
    }

    /** A row the new schema refused: an error, which rolls the whole migration back. */
    private void rejected(String entity, String error) {
        report.skipped(entity, "rejected: " + error);
    }

    private String config(String name) {
        return moodle.one("SELECT value FROM " + p + "config WHERE name = ?", name).map(r -> r.str("value")).orElse(null);
    }

    private Long user(Long moodleId) {
        return moodleId == null ? null : users.get(moodleId);
    }

    // ---- identity

    private void users() {
        String e = "users";
        Set<Long> admins = Arrays.stream(Optional.ofNullable(config("siteadmins")).orElse("").split(","))
                .filter(s -> !s.isBlank()).map(s -> Long.parseLong(s.trim())).collect(Collectors.toSet());
        String guest = config("siteguest");
        for (Db.Row u : moodle.query("SELECT id, username, firstname, lastname, email, suspended, deleted, timecreated, auth, mnethostid"
                + " FROM " + p + "user ORDER BY id")) {
            report.read(e);
            long id = u.lng("id");
            if (u.bool("deleted")) {
                report.skipped(e, "deleted in Moodle (username and email are already overwritten there)");
                continue;
            }
            if (String.valueOf(id).equals(guest)) {
                report.skipped(e, "the guest account (the new system has guest access without an account)");
                continue;
            }
            if (!"manual".equals(u.str("auth"))) {
                report.note(e, "accounts with auth '" + u.str("auth") + "' are migrated as local accounts");
            }
            String username = u.str("username").toLowerCase();
            boolean admin = admins.contains(id);
            Instant created = Optional.ofNullable(time(u.lng("timecreated"))).orElse(Instant.EPOCH);
            fig.db().guarded(() -> {
                long figId = fig.save(e, "idn_user", id,
                        () -> db.id("SELECT id FROM idn_user WHERE username = ?", username),
                        cols("username", username, "firstname", u.str("firstname"), "lastname", u.str("lastname"),
                                "email", Optional.ofNullable(u.str("email")).orElse(""), "suspended", u.bool("suspended"),
                                "site_admin", admin),
                        // An adopted sample account keeps its own creation time and password.
                        cols("created_at", created));
                users.put(id, figId);
                if (admin && migrationUser == null) {
                    migrationUser = figId;
                }
                return figId;
            }, err -> rejected(e, err));
        }
        report.note(e, "passwords are not migrated: Moodle stores SHA-512 crypt hashes, which the new system cannot check;"
                + " a migrated account without a password must set one (sample accounts get SAMPLE_USER_PASSWORD)");
    }

    // ---- course

    private void categories() {
        String e = "course categories";
        for (Db.Row c : moodle.query("SELECT id, name, idnumber, parent, depth, visible, visibleold FROM " + p
                + "course_categories ORDER BY depth, sortorder, id")) {
            report.read(e);
            long id = c.lng("id");
            Long parent = c.lng("parent") == 0 ? null : categories.get(c.lng("parent"));
            if (c.lng("parent") != 0 && parent == null) {
                report.skipped(e, "its parent category was not migrated");
                continue;
            }
            String idnumber = blankToNull(c.str("idnumber"));
            fig.db().guarded(() -> {
                long figId = fig.save(e, "crs_category", id, () -> idnumber != null
                        ? db.id("SELECT id FROM crs_category WHERE idnumber = ?", idnumber)
                        : db.id("SELECT id FROM crs_category WHERE name = ? AND idnumber IS NULL AND "
                                + (parent == null ? "parent_id IS NULL" : "parent_id = " + parent), c.str("name")),
                        cols("name", c.str("name"), "idnumber", idnumber, "parent_id", parent, "depth", c.integer("depth"),
                                "visible", c.bool("visible"), "visible_old", c.bool("visibleold")),
                        cols("path", "/"));
                // The path holds the category's own id, so it is known only after the insert.
                String parentPath = parent == null ? "" : db.one("SELECT path FROM crs_category WHERE id = ?", parent)
                        .orElseThrow().str("path");
                db.update("UPDATE crs_category SET path = ? WHERE id = ? AND path <> ?", parentPath + "/" + figId, figId,
                        parentPath + "/" + figId);
                categories.put(id, figId);
                return figId;
            }, err -> rejected(e, err));
        }
    }

    private void courses() {
        String e = "courses";
        for (Db.Row c : moodle.query("SELECT id, category, fullname, shortname, idnumber, startdate, enddate, visible,"
                + " showgrades, timecreated, format FROM " + p + "course ORDER BY id")) {
            report.read(e);
            long id = c.lng("id");
            if ("site".equals(c.str("format"))) {
                report.skipped(e, "the site front page (Moodle stores it as course " + id + ")");
                continue;
            }
            Long category = categories.get(c.lng("category"));
            if (category == null) {
                report.skipped(e, "its category was not migrated");
                continue;
            }
            Instant created = Optional.ofNullable(time(c.lng("timecreated"))).orElse(Instant.EPOCH);
            Instant start = Optional.ofNullable(time(c.lng("startdate"))).orElse(created);
            fig.db().guarded(() -> {
                long figId = fig.save(e, "crs_course", id,
                        () -> db.id("SELECT id FROM crs_course WHERE shortname = ?", c.str("shortname")),
                        cols("category_id", category, "fullname", c.str("fullname"), "shortname", c.str("shortname"),
                                "idnumber", blankToNull(c.str("idnumber")), "startdate", start,
                                "enddate", time(c.lng("enddate")), "visible", c.bool("visible"),
                                "show_grades", c.bool("showgrades")),
                        cols("created_at", created));
                courses.put(id, figId);
                return figId;
            }, err -> rejected(e, err));
        }
    }

    private void enrolMethods() {
        String e = "enrolment methods";
        Set<String> seenMethods = new HashSet<>();
        for (Db.Row m : moodle.query("SELECT id, enrol, courseid, status, roleid, enrolperiod, enrolstartdate, enrolenddate,"
                + " password, customint3, customint6 FROM " + p + "enrol ORDER BY id")) {
            report.read(e);
            Long course = courses.get(m.lng("courseid"));
            String method = switch (m.str("enrol")) {
                case "manual" -> "MANUAL";
                case "self" -> "SELF";
                case "guest" -> "GUEST";
                default -> null;
            };
            if (course == null) {
                report.skipped(e, "its course was not migrated");
                continue;
            }
            if (method == null) {
                report.skipped(e, "enrolment plugin '" + m.str("enrol") + "' is not part of the new system");
                continue;
            }
            if (!seenMethods.add(course + "/" + method)) {
                report.skipped(e, "a second " + m.str("enrol") + " instance in one course (the new system has one per method)");
                continue;
            }
            String role = m.lng("roleid") == 0 ? "STUDENT" : ROLES.get(roleNames.get(m.lng("roleid")));
            if (role == null) {
                report.skipped(e, "default role '" + roleNames.get(m.lng("roleid")) + "' is not part of the new system");
                continue;
            }
            boolean self = "SELF".equals(method);
            Long period = m.lng("enrolperiod") == 0 ? null : m.lng("enrolperiod");
            fig.db().guarded(() -> {
                long figId = fig.save(e, "crs_enrol_method", m.lng("id"),
                        () -> db.id("SELECT id FROM crs_enrol_method WHERE course_id = ? AND method = ?", course, method),
                        cols("course_id", course, "method", method, "enabled", m.lng("status") == 0, "default_role", role,
                                "enrol_period_seconds", period, "enrol_start", time(m.lng("enrolstartdate")),
                                "enrol_end", time(m.lng("enrolenddate")),
                                "enrolment_key", "MANUAL".equals(method) ? null : blankToNull(m.str("password")),
                                "max_enrolled", self && m.longOrNull("customint3") != null ? m.integer("customint3") : 0,
                                "allow_new", !self || m.longOrNull("customint6") == null || m.bool("customint6")));
                enrolMethods.put(m.lng("id"), figId);
                return figId;
            }, err -> rejected(e, err));
        }
    }

    private void userEnrolments() {
        String e = "user enrolments";
        for (Db.Row ue : moodle.query("SELECT id, enrolid, userid, status, timestart, timeend, timecreated, modifierid FROM "
                + p + "user_enrolments ORDER BY id")) {
            report.read(e);
            Long method = enrolMethods.get(ue.lng("enrolid"));
            Long user = user(ue.lng("userid"));
            if (method == null || user == null) {
                report.skipped(e, method == null ? "its enrolment method was not migrated" : "its user was not migrated");
                continue;
            }
            fig.db().guarded(() -> {
                fig.save(e, "crs_user_enrolment", ue.lng("id"),
                        () -> db.id("SELECT id FROM crs_user_enrolment WHERE method_id = ? AND user_id = ?", method, user),
                        cols("method_id", method, "user_id", user, "status", ue.lng("status") == 0 ? "ACTIVE" : "SUSPENDED",
                                "time_start", time(ue.lng("timestart")), "time_end", time(ue.lng("timeend")),
                                "created_at", Optional.ofNullable(time(ue.lng("timecreated"))).orElse(Instant.EPOCH),
                                "modified_by", user(ue.longOrNull("modifierid"))));
                return null;
            }, err -> rejected(e, err));
        }
    }

    private void roleAssignments() {
        String e = "role assignments";
        for (Db.Row ra : moodle.query("SELECT ra.roleid, ra.userid, ctx.contextlevel, ctx.instanceid FROM " + p
                + "role_assignments ra JOIN " + p + "context ctx ON ctx.id = ra.contextid ORDER BY ra.id")) {
            report.read(e);
            if (ra.integer("contextlevel") != 50) {
                report.skipped(e, "not in a course context (site, category or activity roles are not part of the new system)");
                continue;
            }
            String role = ROLES.get(roleNames.get(ra.lng("roleid")));
            Long course = courses.get(ra.lng("instanceid"));
            Long user = user(ra.lng("userid"));
            if (role == null) {
                report.skipped(e, "role '" + roleNames.get(ra.lng("roleid")) + "' is not part of the new system");
                continue;
            }
            if (course == null || user == null) {
                report.skipped(e, course == null ? "its course was not migrated" : "its user was not migrated");
                continue;
            }
            fig.db().guarded(() -> {
                fig.saveKeyed(e, "crs_role_assignment", cols("course_id", course, "user_id", user, "role", role), cols());
                return null;
            }, err -> rejected(e, err));
        }
    }

    // ---- grading

    private void gradeCategories() {
        String e = "grade categories";
        for (Db.Row c : moodle.query("SELECT id, courseid, parent, depth, fullname, aggregation, keephigh, droplow,"
                + " aggregateonlygraded FROM " + p + "grade_categories ORDER BY depth, id")) {
            report.read(e);
            Long course = courses.get(c.lng("courseid"));
            Long parent = c.longOrNull("parent") == null ? null : gradeCategories.get(c.lng("parent"));
            if (course == null || (c.longOrNull("parent") != null && parent == null)) {
                report.skipped(e, course == null ? "its course was not migrated" : "its parent category was not migrated");
                continue;
            }
            String aggregation = AGGREGATIONS.get(c.integer("aggregation"));
            if (aggregation == null) {
                aggregation = "MEAN";
                report.note(e, "aggregation " + c.integer("aggregation") + " (" + aggregationName(c.integer("aggregation"))
                        + ") is not implemented in the new system and is stored as MEAN (REQ-GRD-01)");
            }
            int dropLow = c.integer("droplow");
            int keepHigh = dropLow > 0 ? 0 : c.integer("keephigh");
            String agg = aggregation;
            fig.db().guarded(() -> {
                long figId = fig.save(e, "grd_category", c.lng("id"), () -> parent == null
                        ? db.id("SELECT id FROM grd_category WHERE course_id = ? AND parent_id IS NULL", course)
                        : db.id("SELECT id FROM grd_category WHERE course_id = ? AND parent_id = ? AND fullname = ?", course,
                                parent, c.str("fullname")),
                        cols("course_id", course, "parent_id", parent, "fullname", c.str("fullname"), "aggregation", agg,
                                "aggregate_only_graded", c.bool("aggregateonlygraded"), "drop_low", dropLow,
                                "keep_high", keepHigh));
                gradeCategories.put(c.lng("id"), figId);
                gradeCategoryAggregation.put(c.lng("id"), agg);
                if (c.longOrNull("parent") != null) {
                    gradeCategoryParent.put(c.lng("id"), c.lng("parent"));
                }
                return figId;
            }, err -> rejected(e, err));
        }
    }

    private static String aggregationName(int code) {
        return switch (code) {
            case 11 -> "simple weighted mean";
            case 12 -> "mean with extra credits";
            case 13 -> "natural";
            case 8 -> "mode";
            default -> "code " + code;
        };
    }

    private void gradeItems() {
        String e = "grade items";
        for (Db.Row i : moodle.query("SELECT id, courseid, categoryid, itemname, itemtype, itemmodule, iteminstance, grademin,"
                + " grademax, gradepass, aggregationcoef, hidden, locked, sortorder FROM " + p + "grade_items ORDER BY id")) {
            report.read(e);
            Long course = courses.get(i.lng("courseid"));
            if (course == null) {
                report.skipped(e, "its course was not migrated");
                continue;
            }
            String type = i.str("itemtype");
            String figType;
            Long category;
            String source = null;
            switch (type) {
                case "course", "category" -> {
                    // Moodle links a total to its category through iteminstance; the new system through category_id.
                    figType = "course".equals(type) ? "COURSE" : "CATEGORY";
                    category = gradeCategories.get(i.lng("iteminstance"));
                }
                case "mod" -> {
                    figType = "ACTIVITY";
                    category = gradeCategories.get(i.lng("categoryid"));
                    Long assignment = "assign".equals(i.str("itemmodule")) ? assignments.get(i.lng("iteminstance")) : null;
                    if (assignment == null) {
                        report.skipped(e, "activity '" + i.str("itemmodule") + "' is not part of the new system"
                                + " or was not migrated");
                        continue;
                    }
                    source = "assignment:" + assignment;
                }
                case "manual" -> {
                    figType = "MANUAL";
                    category = gradeCategories.get(i.lng("categoryid"));
                }
                default -> {
                    report.skipped(e, "item type '" + type + "' is not part of the new system");
                    continue;
                }
            }
            if (category == null) {
                report.skipped(e, "its grade category was not migrated");
                continue;
            }
            // The weight counts only in a weighted mean; elsewhere Moodle leaves aggregationcoef at 0. An item is
            // weighted in its own category, a category total in the parent of its category (the course total in none).
            Long moodleCategory = switch (type) {
                case "mod", "manual" -> i.lng("categoryid");
                case "category" -> gradeCategoryParent.get(i.lng("iteminstance"));
                default -> null;
            };
            double weight = moodleCategory != null && "WEIGHTED_MEAN".equals(gradeCategoryAggregation.get(moodleCategory))
                    ? i.dbl("aggregationcoef") : 1.0;
            Double pass = i.dbl("gradepass") == null || i.dbl("gradepass") == 0 ? null : i.dbl("gradepass");
            String src = source;
            Long cat = category;
            fig.db().guarded(() -> {
                long figId = fig.save(e, "grd_item", i.lng("id"), () -> switch (figType) {
                    case "COURSE", "CATEGORY" -> db.id("SELECT id FROM grd_item WHERE category_id = ? AND itemtype = ?", cat, figType);
                    case "ACTIVITY" -> db.id("SELECT id FROM grd_item WHERE source = ?", src);
                    default -> db.id("SELECT id FROM grd_item WHERE course_id = ? AND itemtype = 'MANUAL' AND itemname = ?",
                            course, i.str("itemname"));
                }, cols("course_id", course, "category_id", cat, "itemname", i.str("itemname"), "itemtype", figType,
                        "source", src, "grade_min", i.dbl("grademin"), "grade_max", i.dbl("grademax"), "grade_pass", pass,
                        "weight", weight, "hidden", i.lng("hidden") != 0, "locked", i.lng("locked") != 0,
                        "sortorder", i.integer("sortorder")));
                gradeItems.put(i.lng("id"), figId);
                if (src != null) {
                    db.update("UPDATE asg_assignment SET grade_item_id = ? WHERE id = ? AND (grade_item_id IS NULL OR grade_item_id <> ?)",
                            figId, Long.parseLong(src.substring("assignment:".length())), figId);
                }
                return figId;
            }, err -> rejected(e, err));
        }
    }

    private void grades() {
        String e = "grades";
        Map<Long, String> itemTypes = new HashMap<>();
        moodle.query("SELECT id, itemtype FROM " + p + "grade_items").forEach(r -> itemTypes.put(r.lng("id"), r.str("itemtype")));
        for (Db.Row g : moodle.query("SELECT id, itemid, userid, rawgrade, finalgrade, hidden, locked, usermodified,"
                + " timecreated, timemodified FROM " + p + "grade_grades ORDER BY id")) {
            report.read(e);
            String type = itemTypes.get(g.lng("itemid"));
            if ("course".equals(type) || "category".equals(type)) {
                report.skipped(e, "course and category totals (Moodle caches them; the new system calculates them)");
                continue;
            }
            if (g.get("rawgrade") == null && g.get("finalgrade") == null && g.lng("hidden") == 0 && g.lng("locked") == 0) {
                report.skipped(e, "empty placeholder rows without a grade");
                continue;
            }
            Long item = gradeItems.get(g.lng("itemid"));
            Long user = user(g.lng("userid"));
            if (item == null || user == null) {
                report.skipped(e, item == null ? "its grade item was not migrated" : "its user was not migrated");
                continue;
            }
            Instant modified = Optional.ofNullable(time(g.longOrNull("timemodified")))
                    .or(() -> Optional.ofNullable(time(g.longOrNull("timecreated")))).orElse(Instant.EPOCH);
            fig.db().guarded(() -> {
                fig.save(e, "grd_grade", g.lng("id"),
                        () -> db.id("SELECT id FROM grd_grade WHERE item_id = ? AND user_id = ?", item, user),
                        cols("item_id", item, "user_id", user, "raw_grade", g.dbl("rawgrade"), "final_grade", g.dbl("finalgrade"),
                                "hidden", g.lng("hidden") != 0, "locked", g.lng("locked") != 0,
                                "grader_id", user(g.longOrNull("usermodified")), "time_modified", modified));
                return null;
            }, err -> rejected(e, err));
        }
    }

    // ---- assignment

    private void assignments() {
        String e = "assignments";
        Long assignModule = moodle.one("SELECT id FROM " + p + "modules WHERE name = 'assign'").map(r -> r.lng("id")).orElse(null);
        for (Db.Row a : moodle.query("SELECT a.id, a.course, a.name, a.intro, a.allowsubmissionsfromdate, a.duedate, a.cutoffdate,"
                + " a.submissiondrafts, a.requiresubmissionstatement, a.grade, a.attemptreopenmethod, a.maxattempts,"
                + " a.completionsubmit, a.teamsubmission, a.timemodified, cm.id AS cmid, cm.completion, cm.completiongradeitemnumber,"
                + " cm.availability FROM " + p + "assign a LEFT JOIN " + p + "course_modules cm ON cm.instance = a.id AND cm.module = ?"
                + " AND cm.deletioninprogress = 0 ORDER BY a.id", assignModule)) {
            report.read(e);
            Long course = courses.get(a.lng("course"));
            if (course == null || a.longOrNull("cmid") == null) {
                report.skipped(e, course == null ? "its course was not migrated" : "no course module (being deleted in Moodle)");
                continue;
            }
            if (a.lng("grade") <= 0) {
                report.skipped(e, "graded with a scale or not graded (the new system grades with points only)");
                continue;
            }
            if (a.bool("teamsubmission")) {
                report.note(e, "group submission settings are not part of the new system; such assignments are migrated as individual ones");
            }
            Map<String, String> config = new HashMap<>();
            moodle.query("SELECT plugin, name, value FROM " + p + "assign_plugin_config WHERE assignment = ? AND subtype = 'assignsubmission'",
                    a.lng("id")).forEach(r -> config.put(r.str("plugin") + "." + r.str("name"), r.str("value")));
            Double pass = moodle.one("SELECT gradepass FROM " + p + "grade_items WHERE itemtype = 'mod' AND itemmodule = 'assign'"
                    + " AND iteminstance = ? AND itemnumber = 0", a.lng("id")).map(r -> r.dbl("gradepass")).filter(v -> v > 0).orElse(null);
            String reopen = switch (Optional.ofNullable(a.str("attemptreopenmethod")).orElse("untilpass")) {
                case "manual" -> "MANUAL";
                case "automatic" -> "AUTOMATIC";
                case "untilpass" -> "UNTIL_PASS";
                default -> {
                    report.note(e, "attempt reopen method '" + a.str("attemptreopenmethod") + "' (no reopening) is stored as"
                            + " MANUAL with one attempt, so no attempt can be added either");
                    yield "NONE";
                }
            };
            int maxAttempts = "NONE".equals(reopen) ? 1 : a.integer("maxattempts");
            String reopenMethod = "NONE".equals(reopen) ? "MANUAL" : reopen;
            String completion;
            if (a.integer("completion") == 0) {
                completion = "NONE";
            } else if (a.longOrNull("completiongradeitemnumber") != null) {
                completion = "GRADE";
            } else if (a.bool("completionsubmit")) {
                completion = "SUBMIT";
            } else {
                completion = "NONE";
                report.note(e, "completion by viewing or by hand is not part of the new system and is stored as NONE");
            }
            fig.db().guarded(() -> {
                long figId = fig.save(e, "asg_assignment", a.lng("id"),
                        () -> db.id("SELECT id FROM asg_assignment WHERE course_id = ? AND name = ?", course, a.str("name")),
                        cols("course_id", course, "name", a.str("name"), "intro", Optional.ofNullable(a.str("intro")).orElse(""),
                                "allow_submissions_from", time(a.lng("allowsubmissionsfromdate")), "due_date", time(a.lng("duedate")),
                                "cutoff_date", time(a.lng("cutoffdate")), "submission_drafts", a.bool("submissiondrafts"),
                                "require_statement", a.bool("requiresubmissionstatement"), "max_grade", (double) a.lng("grade"),
                                "grade_pass", pass, "reopen_method", reopenMethod, "max_attempts", maxAttempts,
                                "online_text_enabled", "1".equals(config.get("onlinetext.enabled")),
                                "file_enabled", "1".equals(config.get("file.enabled")),
                                "max_files", Integer.parseInt(config.getOrDefault("file.maxfilesubmissions", "20")),
                                "max_bytes", Long.parseLong(config.getOrDefault("file.maxsubmissionsizebytes", "0")),
                                "accepted_types", Optional.ofNullable(config.get("file.filetypeslist")).orElse(""),
                                "completion", completion, "availability", blankToNull(a.str("availability")),
                                "time_modified", Optional.ofNullable(time(a.lng("timemodified"))).orElse(Instant.EPOCH)));
                assignments.put(a.lng("id"), figId);
                activityKeys.put(a.lng("cmid"), "assignment:" + figId);
                return figId;
            }, err -> rejected(e, err));
        }
    }

    private void submissions() {
        String e = "submissions";
        for (Db.Row s : moodle.query("SELECT s.id, s.assignment, s.userid, s.attemptnumber, s.status, s.latest, s.timecreated,"
                + " s.timemodified, t.onlinetext FROM " + p + "assign_submission s LEFT JOIN " + p
                + "assignsubmission_onlinetext t ON t.submission = s.id ORDER BY s.id")) {
            report.read(e);
            Long assignment = assignments.get(s.lng("assignment"));
            if (s.lng("userid") == 0) {
                report.skipped(e, "group submissions (the new system has individual submissions only)");
                continue;
            }
            Long user = user(s.lng("userid"));
            if (assignment == null || user == null) {
                report.skipped(e, assignment == null ? "its assignment was not migrated" : "its user was not migrated");
                continue;
            }
            Instant created = Optional.ofNullable(time(s.lng("timecreated"))).orElse(Instant.EPOCH);
            fig.db().guarded(() -> {
                fig.save(e, "asg_submission", s.lng("id"),
                        () -> db.id("SELECT id FROM asg_submission WHERE assignment_id = ? AND user_id = ? AND attempt_number = ?",
                                assignment, user, s.integer("attemptnumber")),
                        cols("assignment_id", assignment, "user_id", user, "attempt_number", s.integer("attemptnumber"),
                                "status", s.str("status").toUpperCase(), "latest", s.bool("latest"),
                                "online_text", s.str("onlinetext"), "time_created", created,
                                "time_modified", Optional.ofNullable(time(s.lng("timemodified"))).orElse(created)));
                return null;
            }, err -> rejected(e, err));
        }
    }

    private void assignmentGrades() {
        String e = "assignment grades";
        for (Db.Row g : moodle.query("SELECT id, assignment, userid, attemptnumber, grade, grader, timemodified FROM " + p
                + "assign_grades ORDER BY id")) {
            report.read(e);
            Long assignment = assignments.get(g.lng("assignment"));
            Long user = user(g.lng("userid"));
            if (assignment == null || user == null) {
                report.skipped(e, assignment == null ? "its assignment was not migrated" : "its user was not migrated");
                continue;
            }
            // Moodle writes -1 for "no grade yet".
            Double grade = g.dbl("grade") == null || g.dbl("grade") < 0 ? null : g.dbl("grade");
            fig.db().guarded(() -> {
                fig.save(e, "asg_grade", g.lng("id"),
                        () -> db.id("SELECT id FROM asg_grade WHERE assignment_id = ? AND user_id = ? AND attempt_number = ?",
                                assignment, user, g.integer("attemptnumber")),
                        cols("assignment_id", assignment, "user_id", user, "attempt_number", g.integer("attemptnumber"),
                                "grade", grade, "grader_id", g.lng("grader") > 0 ? user(g.lng("grader")) : null,
                                "time_modified", Optional.ofNullable(time(g.lng("timemodified"))).orElse(Instant.EPOCH)));
                return null;
            }, err -> rejected(e, err));
        }
    }

    private void overrides() {
        String e = "assignment overrides";
        for (Db.Row o : moodle.query("SELECT assignid, userid, groupid, allowsubmissionsfromdate, duedate, cutoffdate FROM " + p
                + "assign_overrides ORDER BY id")) {
            report.read(e);
            if (o.longOrNull("userid") == null) {
                report.skipped(e, "group overrides (the new system has user overrides only)");
                continue;
            }
            Long assignment = assignments.get(o.lng("assignid"));
            Long user = user(o.lng("userid"));
            if (assignment == null || user == null) {
                report.skipped(e, assignment == null ? "its assignment was not migrated" : "its user was not migrated");
                continue;
            }
            fig.db().guarded(() -> {
                fig.saveKeyed(e, "asg_override", cols("assignment_id", assignment, "user_id", user),
                        cols("allow_submissions_from", time(o.longOrNull("allowsubmissionsfromdate")),
                                "due_date", time(o.longOrNull("duedate")), "cutoff_date", time(o.longOrNull("cutoffdate"))));
                return null;
            }, err -> rejected(e, err));
        }
    }

    private void userFlags() {
        String e = "assignment user flags";
        for (Db.Row f : moodle.query("SELECT assignment, userid, locked, extensionduedate FROM " + p + "assign_user_flags ORDER BY id")) {
            report.read(e);
            Long assignment = assignments.get(f.lng("assignment"));
            Long user = user(f.lng("userid"));
            if (assignment == null || user == null) {
                report.skipped(e, assignment == null ? "its assignment was not migrated" : "its user was not migrated");
                continue;
            }
            fig.db().guarded(() -> {
                fig.saveKeyed(e, "asg_user_flag", cols("assignment_id", assignment, "user_id", user),
                        cols("locked", f.bool("locked"), "extension_due_date", time(f.lng("extensionduedate"))));
                return null;
            }, err -> rejected(e, err));
        }
    }

    // ---- advising (completion)

    private void activities() {
        String e = "activities";
        for (Map.Entry<Long, Long> a : assignments.entrySet()) {
            report.read(e);
            String key = "assignment:" + a.getValue();
            Db.Row row = db.one("SELECT course_id, name FROM asg_assignment WHERE id = ?", a.getValue()).orElseThrow();
            fig.db().guarded(() -> {
                fig.saveKeyed(e, "adv_activity", cols("activity_key", key),
                        cols("course_id", row.lng("course_id"), "name", row.str("name"), "deleted", false));
                return null;
            }, err -> rejected(e, err));
        }
    }

    private void activityCompletions() {
        String e = "activity completions";
        for (Db.Row c : moodle.query("SELECT coursemoduleid, userid, completionstate, timemodified FROM " + p
                + "course_modules_completion ORDER BY id")) {
            report.read(e);
            String key = activityKeys.get(c.lng("coursemoduleid"));
            Long user = user(c.lng("userid"));
            if (key == null || user == null) {
                report.skipped(e, key == null ? "its activity is not an assignment of the new system" : "its user was not migrated");
                continue;
            }
            String state = switch (c.integer("completionstate")) {
                case 1 -> "COMPLETE";
                case 2 -> "COMPLETE_PASS";
                case 3 -> "COMPLETE_FAIL";
                default -> "INCOMPLETE";
            };
            fig.db().guarded(() -> {
                fig.saveKeyed(e, "adv_activity_completion", cols("activity_key", key, "user_id", user),
                        cols("state", state, "time_modified", Optional.ofNullable(time(c.lng("timemodified"))).orElse(Instant.EPOCH)));
                return null;
            }, err -> rejected(e, err));
        }
    }

    private void completionCriteria() {
        String e = "completion criteria";
        for (Db.Row c : moodle.query("SELECT id, course, criteriatype, module, moduleinstance, courseinstance, timeend, gradepass, role"
                + " FROM " + p + "course_completion_criteria ORDER BY id")) {
            report.read(e);
            Long course = courses.get(c.lng("course"));
            String type = CRITERIA.get(c.integer("criteriatype"));
            if (course == null) {
                report.skipped(e, "its course was not migrated");
                continue;
            }
            if (type == null) {
                report.skipped(e, "criterion type " + c.integer("criteriatype") + " (unenrolment or duration) is not part of the new system");
                continue;
            }
            String activity = null;
            Long otherCourse = null;
            String role = null;
            switch (type) {
                case "ACTIVITY" -> {
                    activity = activityKeys.get(c.lng("moduleinstance"));
                    if (activity == null) {
                        report.skipped(e, "activity '" + c.str("module") + "' is not an assignment of the new system");
                        continue;
                    }
                }
                case "COURSE" -> {
                    otherCourse = courses.get(c.lng("courseinstance"));
                    if (otherCourse == null) {
                        report.skipped(e, "the required course was not migrated");
                        continue;
                    }
                }
                case "ROLE" -> {
                    role = ROLES.get(roleNames.get(c.lng("role")));
                    if (role == null) {
                        report.skipped(e, "role '" + roleNames.get(c.lng("role")) + "' is not part of the new system");
                        continue;
                    }
                }
                default -> {
                }
            }
            String a = activity;
            Long o = otherCourse;
            String r = role;
            fig.db().guarded(() -> {
                long figId = fig.save(e, "adv_completion_criterion", c.lng("id"), () -> db.id(
                        "SELECT id FROM adv_completion_criterion WHERE course_id = ? AND criterion_type = ?"
                                + " AND COALESCE(activity_key, '') = ? AND COALESCE(other_course_id, 0) = ? AND COALESCE(role, '') = ?",
                        course, type, a == null ? "" : a, o == null ? 0L : o, r == null ? "" : r),
                        cols("course_id", course, "criterion_type", type, "activity_key", a, "other_course_id", o, "role", r,
                                "grade_pass", "GRADE".equals(type) ? c.dbl("gradepass") : null,
                                "time_end", "DATE".equals(type) ? time(c.lng("timeend")) : null));
                criteria.put(c.lng("id"), figId);
                return figId;
            }, err -> rejected(e, err));
        }
    }

    private void completionAggregation() {
        String e = "completion aggregation";
        for (Db.Row m : moodle.query("SELECT course, criteriatype, method FROM " + p + "course_completion_aggr_methd ORDER BY id")) {
            report.read(e);
            Long course = courses.get(m.lng("course"));
            String type = m.longOrNull("criteriatype") == null ? "OVERALL" : CRITERIA.get(m.integer("criteriatype"));
            if (course == null || type == null) {
                report.skipped(e, course == null ? "its course was not migrated" : "its criterion type is not part of the new system");
                continue;
            }
            String method = m.integer("method") == 2 ? "ANY" : "ALL";
            fig.db().guarded(() -> {
                fig.saveKeyed(e, "adv_completion_aggregation", cols("course_id", course, "criterion_type", type), cols("method", method));
                return null;
            }, err -> rejected(e, err));
        }
    }

    private void courseCompletions() {
        String e = "course completions";
        for (Db.Row c : moodle.query("SELECT userid, course, timecompleted FROM " + p + "course_completions ORDER BY id")) {
            report.read(e);
            Long course = courses.get(c.lng("course"));
            Long user = user(c.lng("userid"));
            if (course == null || user == null) {
                report.skipped(e, course == null ? "its course was not migrated" : "its user was not migrated");
                continue;
            }
            fig.db().guarded(() -> {
                fig.saveKeyed(e, "adv_course_completion", cols("course_id", course, "user_id", user),
                        cols("time_completed", time(c.longOrNull("timecompleted"))));
                return null;
            }, err -> rejected(e, err));
        }
    }

    private void criterionMarks() {
        String e = "criterion marks";
        Map<Long, Integer> types = new HashMap<>();
        moodle.query("SELECT id, criteriatype FROM " + p + "course_completion_criteria").forEach(r -> types.put(r.lng("id"), r.integer("criteriatype")));
        for (Db.Row m : moodle.query("SELECT userid, criteriaid, timecompleted FROM " + p + "course_completion_crit_compl ORDER BY id")) {
            report.read(e);
            Integer type = types.get(m.lng("criteriaid"));
            if (type == null || (type != 1 && type != 7)) {
                report.skipped(e, "completion of an activity, course, date or grade criterion (Moodle caches it; the new system works it out)");
                continue;
            }
            Long criterion = criteria.get(m.lng("criteriaid"));
            Long user = user(m.lng("userid"));
            if (criterion == null || user == null || time(m.longOrNull("timecompleted")) == null) {
                report.skipped(e, criterion == null ? "its criterion was not migrated"
                        : user == null ? "its user was not migrated" : "not completed");
                continue;
            }
            // Moodle does not store who marked a role criterion; the self criterion is marked by the student.
            Long markedBy = type == 1 ? user : migrationUser;
            if (type == 7) {
                report.note(e, "Moodle does not store who marked a criterion by role; the migration records the site administrator");
            }
            fig.db().guarded(() -> {
                fig.saveKeyed(e, "adv_criterion_mark", cols("criterion_id", criterion, "user_id", user),
                        cols("marked_by", markedBy, "time_completed", time(m.lng("timecompleted"))));
                return null;
            }, err -> rejected(e, err));
        }
    }

    // ---- files

    private void files() {
        String e = "files";
        Set<String> userAreas = new HashSet<>(List.of("assignsubmission_file/submission_files", "user/private", "course/overviewfiles",
                "mod_assign/introattachment"));
        for (Db.Row f : moodle.query("SELECT component, filearea, filename FROM " + p + "files WHERE filename <> '.' ORDER BY id")) {
            report.read(e);
            String area = f.str("component") + "/" + f.str("filearea");
            report.skipped(e, userAreas.contains(area)
                    ? "file contents are not migrated yet (" + area + "); see MAPPING.md"
                    : "system file of Moodle (" + area + ")");
        }
    }
}
