package com.figlms.migration;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Checks a migration independently of the migration code: for each entity it writes a "fingerprint" of every row
 * on both sides with its own SQL (natural keys and the migrated values, never database ids), applying the keep rules of
 * MAPPING.md again on the Moodle side, and compares the two as multisets. Every kept Moodle row must be in the new
 * system with the same values, once, and the new system must have no other row of these entities. Passwords and
 * creation times are not compared (passwords are not migrated; creation times of adopted sample rows stay).
 *
 * <p>{@code ./mvnw -q compile exec:java -Dexec.mainClass=com.figlms.migration.Verify}, or {@code verify.sh}.
 */
public final class Verify {

    /** One entity: a query per side that returns one text column, {@code fp}. */
    record Check(String name, String moodle, String fig) {
    }

    /** Fingerprints with their counts, so a duplicated row is seen as one too many. */
    record Result(String name, Map<String, Long> moodle, Map<String, Long> fig) {

        static Map<String, Long> difference(Map<String, Long> a, Map<String, Long> b) {
            Map<String, Long> d = new TreeMap<>();
            a.forEach((fp, n) -> {
                long left = n - b.getOrDefault(fp, 0L);
                if (left > 0) {
                    d.put(fp, left);
                }
            });
            return d;
        }

        Map<String, Long> missing() {
            return difference(moodle, fig);
        }

        Map<String, Long> extra() {
            return difference(fig, moodle);
        }

        long moodleRows() {
            return moodle.values().stream().mapToLong(Long::longValue).sum();
        }

        long figRows() {
            return fig.values().stream().mapToLong(Long::longValue).sum();
        }

        long missingRows() {
            return missing().values().stream().mapToLong(Long::longValue).sum();
        }

        long extraRows() {
            return extra().values().stream().mapToLong(Long::longValue).sum();
        }
    }

    private Verify() {
    }

    /** Unix seconds of a TIMESTAMP WITH TIME ZONE column, 0 when NULL (Moodle's "not set"). */
    private static String epoch(String column) {
        return "CAST(COALESCE(CAST(EXTRACT(EPOCH FROM " + column + ") AS BIGINT), 0) AS VARCHAR(20))";
    }

    /** A Moodle Unix time, as text. */
    private static String t(String column) {
        return "CAST(COALESCE(" + column + ", 0) AS VARCHAR(20))";
    }

    private static String num(String column) {
        return "COALESCE(CAST(CAST(" + column + " AS DECIMAL(15, 5)) AS VARCHAR(30)), '-')";
    }

    private static String bool(String column) {
        return "CASE WHEN " + column + " THEN '1' ELSE '0' END";
    }

    /** A Moodle 0/1 (or "0 = no, anything else = yes") column, as '0' or '1'. */
    private static String flag(String column) {
        return "CASE WHEN COALESCE(" + column + ", 0) <> 0 THEN '1' ELSE '0' END";
    }

    private static String txt(String column) {
        return "COALESCE(CAST(" + column + " AS VARCHAR(1333)), '')";
    }

    private static String join(String... parts) {
        return String.join(" || '|' || ", parts);
    }

    private static String role(String shortname) {
        return "CASE " + shortname + " WHEN 'student' THEN 'STUDENT' WHEN 'teacher' THEN 'TEACHER'"
                + " WHEN 'editingteacher' THEN 'EDITING_TEACHER' WHEN 'manager' THEN 'MANAGER' END";
    }

    /**
     * The Moodle-side queries apply the importer's keep rules again, written independently (MAPPING.md): kept
     * users are not deleted and not the guest, kept courses are not the front page, kept assignments are graded with
     * points and have a course module that is not being deleted.
     */
    static List<Check> checks(String p) {
        String guest = "(SELECT CAST(value AS BIGINT) FROM " + p + "config WHERE name = 'siteguest')";
        String assignModule = "(SELECT id FROM " + p + "modules WHERE name = 'assign')";
        String keptUser = "(SELECT id FROM " + p + "user WHERE deleted = 0 AND id <> " + guest + ")";
        String keptAssign = "(SELECT a.id FROM " + p + "assign a JOIN " + p + "course c ON c.id = a.course AND c.format <> 'site'"
                + " WHERE a.grade > 0 AND EXISTS (SELECT 1 FROM " + p + "course_modules cm WHERE cm.instance = a.id"
                + " AND cm.module = " + assignModule + " AND cm.deletioninprogress = 0))";
        String keptCourse = "(SELECT id FROM " + p + "course WHERE format <> 'site')";
        String aggregation = "CASE gc.aggregation WHEN 0 THEN 'MEAN' WHEN 10 THEN 'WEIGHTED_MEAN' WHEN 2 THEN 'MEDIAN'"
                + " WHEN 4 THEN 'MIN' WHEN 6 THEN 'MAX' ELSE 'MEAN' END";
        String criterionType = "CASE cr.criteriatype WHEN 1 THEN 'SELF' WHEN 2 THEN 'DATE' WHEN 4 THEN 'ACTIVITY' WHEN 6 THEN 'GRADE'"
                + " WHEN 7 THEN 'ROLE' WHEN 8 THEN 'COURSE' END";
        String plugin = "(SELECT value FROM " + p + "assign_plugin_config pc WHERE pc.assignment = a.id AND pc.subtype = 'assignsubmission'"
                + " AND pc.plugin = '%s' AND pc.name = '%s')";
        return List.of(
                new Check("users",
                        "SELECT " + join("LOWER(username)", "firstname", "lastname", "email", flag("suspended")) + " AS fp FROM " + p
                                + "user WHERE id IN " + keptUser,
                        "SELECT " + join("username", "firstname", "lastname", "email", bool("suspended"))
                                + " AS fp FROM idn_user WHERE deleted = FALSE"),
                new Check("site administrators", null, "SELECT username AS fp FROM idn_user WHERE site_admin = TRUE"),
                new Check("course categories",
                        "SELECT " + join("c.name", txt("c.idnumber"), txt("pa.name"), flag("c.visible"), flag("c.visibleold"))
                                + " AS fp FROM " + p + "course_categories c LEFT JOIN " + p + "course_categories pa ON pa.id = c.parent",
                        "SELECT " + join("c.name", txt("c.idnumber"), txt("pa.name"), bool("c.visible"), bool("c.visible_old"))
                                + " AS fp FROM crs_category c LEFT JOIN crs_category pa ON pa.id = c.parent_id"),
                new Check("courses",
                        "SELECT " + join("c.shortname", "c.fullname", "cat.name", txt("c.idnumber"),
                                t("CASE WHEN c.startdate = 0 THEN c.timecreated ELSE c.startdate END"), t("c.enddate"), flag("c.visible"),
                                flag("c.showgrades")) + " AS fp FROM " + p + "course c JOIN " + p
                                + "course_categories cat ON cat.id = c.category WHERE c.id IN " + keptCourse,
                        "SELECT " + join("c.shortname", "c.fullname", "cat.name", txt("c.idnumber"), epoch("c.startdate"), epoch("c.enddate"),
                                bool("c.visible"), bool("c.show_grades")) + " AS fp FROM crs_course c JOIN crs_category cat ON cat.id = c.category_id"),
                new Check("enrolment methods",
                        "SELECT " + join("c.shortname", "UPPER(e.enrol)", "CASE WHEN e.status = 0 THEN '1' ELSE '0' END",
                                "COALESCE(" + role("r.shortname") + ", 'STUDENT')", t("NULLIF(e.enrolperiod, 0)"), t("e.enrolstartdate"),
                                t("e.enrolenddate"), "CASE WHEN e.enrol = 'manual' THEN '' ELSE " + txt("e.password") + " END",
                                "CASE WHEN e.enrol = 'self' THEN " + t("e.customint3") + " ELSE '0' END",
                                "CASE WHEN e.enrol = 'self' AND e.customint6 = 0 THEN '0' ELSE '1' END") + " AS fp FROM " + p + "enrol e"
                                + " JOIN " + p + "course c ON c.id = e.courseid LEFT JOIN " + p + "role r ON r.id = e.roleid"
                                + " WHERE e.enrol IN ('manual', 'self', 'guest') AND c.id IN " + keptCourse
                                + " AND (e.roleid = 0 OR " + role("r.shortname") + " IS NOT NULL)"
                                + " AND e.id = (SELECT MIN(e2.id) FROM " + p + "enrol e2 WHERE e2.courseid = e.courseid AND e2.enrol = e.enrol)",
                        "SELECT " + join("c.shortname", "m.method", bool("m.enabled"), "m.default_role", t("m.enrol_period_seconds"),
                                epoch("m.enrol_start"), epoch("m.enrol_end"), txt("m.enrolment_key"), t("m.max_enrolled"), bool("m.allow_new"))
                                + " AS fp FROM crs_enrol_method m JOIN crs_course c ON c.id = m.course_id"),
                new Check("user enrolments",
                        "SELECT " + join("LOWER(u.username)", "c.shortname", "UPPER(e.enrol)",
                                "CASE WHEN ue.status = 0 THEN 'ACTIVE' ELSE 'SUSPENDED' END", t("ue.timestart"), t("ue.timeend"))
                                + " AS fp FROM " + p + "user_enrolments ue JOIN " + p + "enrol e ON e.id = ue.enrolid JOIN " + p
                                + "course c ON c.id = e.courseid JOIN " + p + "user u ON u.id = ue.userid LEFT JOIN " + p + "role r ON r.id = e.roleid"
                                + " WHERE e.enrol IN ('manual', 'self', 'guest') AND u.id IN " + keptUser + " AND c.id IN " + keptCourse
                                + " AND (e.roleid = 0 OR " + role("r.shortname") + " IS NOT NULL)"
                                + " AND e.id = (SELECT MIN(e2.id) FROM " + p + "enrol e2 WHERE e2.courseid = e.courseid AND e2.enrol = e.enrol)",
                        "SELECT " + join("u.username", "c.shortname", "m.method", "ue.status", epoch("ue.time_start"), epoch("ue.time_end"))
                                + " AS fp FROM crs_user_enrolment ue JOIN crs_enrol_method m ON m.id = ue.method_id"
                                + " JOIN crs_course c ON c.id = m.course_id JOIN idn_user u ON u.id = ue.user_id"),
                new Check("role assignments",
                        "SELECT " + join("LOWER(u.username)", "c.shortname", role("r.shortname")) + " AS fp FROM " + p + "role_assignments ra"
                                + " JOIN " + p + "context ctx ON ctx.id = ra.contextid AND ctx.contextlevel = 50 JOIN " + p
                                + "course c ON c.id = ctx.instanceid JOIN " + p + "role r ON r.id = ra.roleid JOIN " + p
                                + "user u ON u.id = ra.userid WHERE " + role("r.shortname") + " IS NOT NULL AND u.id IN " + keptUser
                                + " AND c.id IN " + keptCourse,
                        "SELECT " + join("u.username", "c.shortname", "ra.role") + " AS fp FROM crs_role_assignment ra"
                                + " JOIN crs_course c ON c.id = ra.course_id JOIN idn_user u ON u.id = ra.user_id"),
                new Check("grade categories",
                        "SELECT " + join("c.shortname", "gc.fullname", txt("pa.fullname"), aggregation, t("gc.droplow"),
                                "CASE WHEN gc.droplow > 0 THEN '0' ELSE " + t("gc.keephigh") + " END", flag("gc.aggregateonlygraded"))
                                + " AS fp FROM " + p + "grade_categories gc JOIN " + p + "course c ON c.id = gc.courseid LEFT JOIN " + p
                                + "grade_categories pa ON pa.id = gc.parent WHERE c.id IN " + keptCourse,
                        "SELECT " + join("c.shortname", "gc.fullname", txt("pa.fullname"), "gc.aggregation", t("gc.drop_low"), t("gc.keep_high"),
                                bool("gc.aggregate_only_graded")) + " AS fp FROM grd_category gc JOIN crs_course c ON c.id = gc.course_id"
                                + " LEFT JOIN grd_category pa ON pa.id = gc.parent_id"),
                new Check("grade items",
                        "SELECT " + join("c.shortname", "UPPER(CASE i.itemtype WHEN 'mod' THEN 'activity' ELSE i.itemtype END)",
                                txt("i.itemname"), txt("owner.fullname"), num("i.grademin"), num("i.grademax"),
                                "CASE WHEN i.gradepass = 0 THEN '-' ELSE " + num("i.gradepass") + " END",
                                "CASE WHEN wc.aggregation = 10 THEN " + num("i.aggregationcoef") + " ELSE " + num("1") + " END",
                                flag("i.hidden"), flag("i.locked")) + " AS fp FROM " + p + "grade_items i JOIN " + p
                                + "course c ON c.id = i.courseid LEFT JOIN " + p + "grade_categories owner ON owner.id = CASE"
                                + " WHEN i.itemtype IN ('course', 'category') THEN i.iteminstance ELSE i.categoryid END LEFT JOIN " + p
                                + "grade_categories wc ON wc.id = CASE WHEN i.itemtype = 'category' THEN owner.parent"
                                + " WHEN i.itemtype = 'course' THEN NULL ELSE i.categoryid END"
                                + " WHERE c.id IN " + keptCourse + " AND (i.itemtype IN ('course', 'category', 'manual')"
                                + " OR (i.itemtype = 'mod' AND i.itemmodule = 'assign' AND i.iteminstance IN " + keptAssign + "))",
                        "SELECT " + join("c.shortname", "i.itemtype", txt("i.itemname"), txt("gc.fullname"), num("i.grade_min"), num("i.grade_max"),
                                num("i.grade_pass"), num("i.weight"), bool("i.hidden"), bool("i.locked")) + " AS fp FROM grd_item i"
                                + " JOIN crs_course c ON c.id = i.course_id JOIN grd_category gc ON gc.id = i.category_id"),
                new Check("grades",
                        "SELECT " + join("LOWER(u.username)", "c.shortname", txt("i.itemname"), num("g.rawgrade"), num("g.finalgrade"),
                                flag("g.hidden"), flag("g.locked")) + " AS fp FROM " + p + "grade_grades g JOIN " + p
                                + "grade_items i ON i.id = g.itemid JOIN " + p + "course c ON c.id = i.courseid JOIN " + p + "user u ON u.id = g.userid"
                                + " WHERE (i.itemtype = 'manual' OR (i.itemtype = 'mod' AND i.itemmodule = 'assign' AND i.iteminstance IN "
                                + keptAssign + ")) AND u.id IN " + keptUser + " AND c.id IN " + keptCourse
                                + " AND NOT (g.rawgrade IS NULL AND g.finalgrade IS NULL AND g.hidden = 0 AND g.locked = 0)",
                        "SELECT " + join("u.username", "c.shortname", txt("i.itemname"), num("g.raw_grade"), num("g.final_grade"),
                                bool("g.hidden"), bool("g.locked")) + " AS fp FROM grd_grade g JOIN grd_item i ON i.id = g.item_id"
                                + " JOIN crs_course c ON c.id = i.course_id JOIN idn_user u ON u.id = g.user_id"),
                new Check("assignments",
                        "SELECT " + join("c.shortname", "a.name", t("a.allowsubmissionsfromdate"), t("a.duedate"), t("a.cutoffdate"),
                                num("a.grade"), "COALESCE((SELECT " + num("NULLIF(gi.gradepass, 0)") + " FROM " + p + "grade_items gi"
                                        + " WHERE gi.itemtype = 'mod' AND gi.itemmodule = 'assign' AND gi.iteminstance = a.id AND gi.itemnumber = 0), '-')",
                                flag("a.submissiondrafts"), flag("a.requiresubmissionstatement"),
                                "CASE a.attemptreopenmethod WHEN 'automatic' THEN 'AUTOMATIC' WHEN 'untilpass' THEN 'UNTIL_PASS' ELSE 'MANUAL' END",
                                "CASE WHEN a.attemptreopenmethod IN ('manual', 'automatic', 'untilpass') THEN " + t("a.maxattempts") + " ELSE '1' END",
                                "CASE WHEN cm.completion = 0 THEN 'NONE' WHEN cm.completiongradeitemnumber IS NOT NULL THEN 'GRADE'"
                                        + " WHEN a.completionsubmit = 1 THEN 'SUBMIT' ELSE 'NONE' END",
                                "CASE WHEN " + plugin.formatted("onlinetext", "enabled") + " = '1' THEN '1' ELSE '0' END",
                                "CASE WHEN " + plugin.formatted("file", "enabled") + " = '1' THEN '1' ELSE '0' END",
                                "COALESCE(" + plugin.formatted("file", "maxfilesubmissions") + ", '20')",
                                "COALESCE(" + plugin.formatted("file", "maxsubmissionsizebytes") + ", '0')",
                                "COALESCE(" + plugin.formatted("file", "filetypeslist") + ", '')")
                                + " AS fp FROM " + p + "assign a JOIN " + p + "course c ON c.id = a.course JOIN " + p
                                + "course_modules cm ON cm.instance = a.id AND cm.module = " + assignModule + " AND cm.deletioninprogress = 0"
                                + " WHERE a.id IN " + keptAssign,
                        "SELECT " + join("c.shortname", "a.name", epoch("a.allow_submissions_from"), epoch("a.due_date"), epoch("a.cutoff_date"),
                                num("a.max_grade"), num("a.grade_pass"), bool("a.submission_drafts"), bool("a.require_statement"), "a.reopen_method",
                                t("a.max_attempts"), "a.completion", bool("a.online_text_enabled"), bool("a.file_enabled"), t("a.max_files"),
                                t("a.max_bytes"), "a.accepted_types") + " AS fp FROM asg_assignment a JOIN crs_course c ON c.id = a.course_id"),
                new Check("submissions",
                        "SELECT " + join("LOWER(u.username)", "a.name", t("s.attemptnumber"), "UPPER(s.status)", flag("s.latest"),
                                txt("t.onlinetext")) + " AS fp FROM " + p + "assign_submission s JOIN " + p + "assign a ON a.id = s.assignment JOIN "
                                + p + "user u ON u.id = s.userid LEFT JOIN " + p + "assignsubmission_onlinetext t ON t.submission = s.id"
                                + " WHERE s.userid IN " + keptUser + " AND a.id IN " + keptAssign,
                        "SELECT " + join("u.username", "a.name", t("s.attempt_number"), "s.status", bool("s.latest"), txt("s.online_text"))
                                + " AS fp FROM asg_submission s JOIN asg_assignment a ON a.id = s.assignment_id JOIN idn_user u ON u.id = s.user_id"),
                new Check("assignment grades",
                        "SELECT " + join("LOWER(u.username)", "a.name", t("g.attemptnumber"), "CASE WHEN g.grade < 0 THEN '-' ELSE "
                                + num("g.grade") + " END", txt("CASE WHEN g.grader IN " + keptUser + " THEN gr.username END"))
                                + " AS fp FROM " + p + "assign_grades g JOIN " + p + "assign a ON a.id = g.assignment JOIN " + p
                                + "user u ON u.id = g.userid LEFT JOIN " + p + "user gr ON gr.id = g.grader"
                                + " WHERE g.userid IN " + keptUser + " AND a.id IN " + keptAssign,
                        "SELECT " + join("u.username", "a.name", t("g.attempt_number"), num("g.grade"), txt("gr.username"))
                                + " AS fp FROM asg_grade g JOIN asg_assignment a ON a.id = g.assignment_id JOIN idn_user u ON u.id = g.user_id"
                                + " LEFT JOIN idn_user gr ON gr.id = g.grader_id"),
                new Check("assignment overrides",
                        "SELECT " + join("LOWER(u.username)", "a.name", t("o.allowsubmissionsfromdate"), t("o.duedate"), t("o.cutoffdate"))
                                + " AS fp FROM " + p + "assign_overrides o JOIN " + p + "assign a ON a.id = o.assignid JOIN " + p
                                + "user u ON u.id = o.userid WHERE o.userid IN " + keptUser + " AND a.id IN " + keptAssign,
                        "SELECT " + join("u.username", "a.name", epoch("o.allow_submissions_from"), epoch("o.due_date"), epoch("o.cutoff_date"))
                                + " AS fp FROM asg_override o JOIN asg_assignment a ON a.id = o.assignment_id JOIN idn_user u ON u.id = o.user_id"),
                new Check("assignment user flags",
                        "SELECT " + join("LOWER(u.username)", "a.name", flag("f.locked"), t("f.extensionduedate")) + " AS fp FROM " + p
                                + "assign_user_flags f JOIN " + p + "assign a ON a.id = f.assignment JOIN " + p + "user u ON u.id = f.userid"
                                + " WHERE f.userid IN " + keptUser + " AND a.id IN " + keptAssign,
                        "SELECT " + join("u.username", "a.name", bool("f.locked"), epoch("f.extension_due_date")) + " AS fp FROM asg_user_flag f"
                                + " JOIN asg_assignment a ON a.id = f.assignment_id JOIN idn_user u ON u.id = f.user_id"),
                new Check("activity completions",
                        "SELECT " + join("LOWER(u.username)", "a.name", "CASE mc.completionstate WHEN 1 THEN 'COMPLETE'"
                                + " WHEN 2 THEN 'COMPLETE_PASS' WHEN 3 THEN 'COMPLETE_FAIL' ELSE 'INCOMPLETE' END") + " AS fp FROM " + p
                                + "course_modules_completion mc JOIN " + p + "course_modules cm ON cm.id = mc.coursemoduleid AND cm.module = "
                                + assignModule + " JOIN " + p + "assign a ON a.id = cm.instance JOIN " + p + "user u ON u.id = mc.userid"
                                + " WHERE mc.userid IN " + keptUser + " AND a.id IN " + keptAssign,
                        "SELECT " + join("u.username", "a.name", "ac.state") + " AS fp FROM adv_activity_completion ac"
                                + " JOIN adv_activity a ON a.activity_key = ac.activity_key JOIN idn_user u ON u.id = ac.user_id"),
                new Check("completion criteria",
                        "SELECT " + join("c.shortname", criterionType, "COALESCE(oc.shortname, a.name, " + role("r.shortname") + ", '')",
                                "CASE WHEN cr.criteriatype = 6 THEN " + num("cr.gradepass") + " ELSE '-' END",
                                "CASE WHEN cr.criteriatype = 2 THEN " + t("cr.timeend") + " ELSE '0' END") + " AS fp FROM " + p
                                + "course_completion_criteria cr JOIN " + p + "course c ON c.id = cr.course LEFT JOIN " + p
                                + "course oc ON oc.id = cr.courseinstance AND oc.id IN " + keptCourse + " LEFT JOIN " + p
                                + "course_modules cm ON cm.id = cr.moduleinstance AND cr.criteriatype = 4 AND cm.module = " + assignModule
                                + " LEFT JOIN " + p + "assign a ON a.id = cm.instance AND a.id IN " + keptAssign + " LEFT JOIN " + p
                                + "role r ON r.id = cr.role WHERE c.id IN " + keptCourse + " AND (cr.criteriatype IN (1, 2, 6)"
                                + " OR (cr.criteriatype = 4 AND a.id IS NOT NULL) OR (cr.criteriatype = 8 AND oc.id IS NOT NULL)"
                                + " OR (cr.criteriatype = 7 AND " + role("r.shortname") + " IS NOT NULL))",
                        "SELECT " + join("c.shortname", "cr.criterion_type", "COALESCE(oc.shortname, a.name, cr.role, '')", num("cr.grade_pass"),
                                epoch("cr.time_end")) + " AS fp FROM adv_completion_criterion cr JOIN crs_course c ON c.id = cr.course_id"
                                + " LEFT JOIN crs_course oc ON oc.id = cr.other_course_id LEFT JOIN adv_activity a ON a.activity_key = cr.activity_key"),
                new Check("completion aggregation",
                        "SELECT " + join("c.shortname", "COALESCE(" + criterionType.replace("cr.", "m.") + ", 'OVERALL')",
                                "CASE WHEN m.method = 2 THEN 'ANY' ELSE 'ALL' END") + " AS fp FROM " + p + "course_completion_aggr_methd m JOIN "
                                + p + "course c ON c.id = m.course WHERE c.id IN " + keptCourse
                                + " AND (m.criteriatype IS NULL OR m.criteriatype IN (1, 2, 4, 6, 7, 8))",
                        "SELECT " + join("c.shortname", "m.criterion_type", "m.method") + " AS fp FROM adv_completion_aggregation m"
                                + " JOIN crs_course c ON c.id = m.course_id"),
                new Check("course completions",
                        "SELECT " + join("LOWER(u.username)", "c.shortname", t("cc.timecompleted")) + " AS fp FROM " + p + "course_completions cc"
                                + " JOIN " + p + "course c ON c.id = cc.course JOIN " + p + "user u ON u.id = cc.userid"
                                + " WHERE cc.userid IN " + keptUser + " AND c.id IN " + keptCourse,
                        "SELECT " + join("u.username", "c.shortname", epoch("cc.time_completed")) + " AS fp FROM adv_course_completion cc"
                                + " JOIN crs_course c ON c.id = cc.course_id JOIN idn_user u ON u.id = cc.user_id"),
                new Check("criterion marks",
                        "SELECT " + join("LOWER(u.username)", "c.shortname", criterionType, t("cc.timecompleted")) + " AS fp FROM " + p
                                + "course_completion_crit_compl cc JOIN " + p + "course_completion_criteria cr ON cr.id = cc.criteriaid JOIN "
                                + p + "course c ON c.id = cr.course JOIN " + p + "user u ON u.id = cc.userid LEFT JOIN " + p + "role r ON r.id = cr.role"
                                + " WHERE cc.userid IN " + keptUser + " AND c.id IN " + keptCourse + " AND COALESCE(cc.timecompleted, 0) <> 0"
                                + " AND (cr.criteriatype = 1 OR (cr.criteriatype = 7 AND " + role("r.shortname") + " IS NOT NULL))",
                        "SELECT " + join("u.username", "c.shortname", "cr.criterion_type", epoch("mk.time_completed")) + " AS fp FROM adv_criterion_mark mk"
                                + " JOIN adv_completion_criterion cr ON cr.id = mk.criterion_id JOIN crs_course c ON c.id = cr.course_id"
                                + " JOIN idn_user u ON u.id = mk.user_id"));
    }

    static List<Result> run(Connection moodle, Connection fig, String prefix) {
        Db m = new Db(moodle);
        Db f = new Db(fig);
        List<Result> results = new ArrayList<>();
        for (Check check : checks(prefix)) {
            Map<String, Long> moodleSide = check.moodle() != null ? fingerprints(m, check.moodle()) : siteAdmins(m, prefix);
            results.add(new Result(check.name(), moodleSide, fingerprints(f, check.fig())));
        }
        return results;
    }

    /** The {@code siteadmins} setting is a list of ids, which SQL cannot split portably. */
    private static Map<String, Long> siteAdmins(Db m, String prefix) {
        String admins = m.one("SELECT value FROM " + prefix + "config WHERE name = 'siteadmins'").map(r -> r.str("value")).orElse("");
        Map<String, Long> result = new TreeMap<>();
        for (String id : Arrays.stream(admins.split(",")).filter(s -> !s.isBlank()).toList()) {
            m.one("SELECT LOWER(username) AS u FROM " + prefix + "user WHERE id = ? AND deleted = 0", Long.parseLong(id.trim()))
                    .ifPresent(r -> result.merge(r.str("u"), 1L, Long::sum));
        }
        return result;
    }

    private static Map<String, Long> fingerprints(Db db, String sql) {
        Map<String, Long> counts = new TreeMap<>();
        db.query(sql).forEach(r -> counts.merge(r.str("fp"), 1L, Long::sum));
        return counts;
    }

    /** The comparison as a Markdown table, ten sample rows and every difference. */
    static String table(List<Result> results) {
        StringBuilder sb = new StringBuilder();
        sb.append("| Entity | Moodle | New system | Same | Missing in the new system | Only in the new system |\n");
        sb.append("|---|---:|---:|---:|---:|---:|\n");
        for (Result r : results) {
            sb.append("| ").append(r.name()).append(" | ").append(r.moodleRows()).append(" | ").append(r.figRows())
                    .append(" | ").append(r.moodleRows() - r.missingRows()).append(" | ").append(r.missingRows()).append(" | ")
                    .append(r.extraRows()).append(" |\n");
        }
        sb.append("\nTen sample rows, identical on both sides:\n\n");
        List<String> samples = new ArrayList<>();
        for (int round = 0; samples.size() < 10 && round < 10; round++) {
            for (Result r : results) {
                List<String> same = r.moodle().keySet().stream().filter(r.fig()::containsKey).toList();
                if (round < same.size() && samples.size() < 10) {
                    samples.add(r.name() + ": " + same.get(round));
                }
            }
        }
        samples.forEach(s -> sb.append("- `").append(s).append("`\n"));
        for (Result r : results) {
            r.missing().forEach((s, n) -> sb.append("\nMISSING ").append(r.name()).append(" (").append(n).append("x): ").append(s));
            r.extra().forEach((s, n) -> sb.append("\nONLY IN NEW SYSTEM ").append(r.name()).append(" (").append(n).append("x): ").append(s));
        }
        return sb.append('\n').toString();
    }

    public static void main(String[] args) throws SQLException {
        Settings settings = Settings.fromEnvironment();
        try (Connection moodle = settings.moodle(); Connection fig = settings.fig()) {
            List<Result> results = run(moodle, fig, settings.prefix());
            System.out.print(table(results));
            long missing = results.stream().mapToLong(Result::missingRows).sum();
            long extra = results.stream().mapToLong(Result::extraRows).sum();
            if (missing + extra > 0) {
                System.out.println(missing + " Moodle row(s) are missing or different in the new system, " + extra
                        + " row(s) are only in the new system.");
                System.exit(1);
            }
            System.out.println("Every Moodle row the mapping keeps is in the new system, with the compared values, and no other row.");
        }
    }
}
