package com.figlms.migration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * The migration on the real sample data: {@code moodle-sample.sql} is Moodle 5.3.1 with the data of
 * infra/sample-data (see make-test-fixture.py), and the new system's database is built by the backend's own Flyway
 * scripts, sample data included, as on a fresh installation. Both are H2 in PostgreSQL mode.
 */
class MoodleImportTest {

    private static final Path FLYWAY = Path.of("../../backend/src/main/resources/db/migration");

    private Connection moodle;
    private Connection fig;
    private Db m;
    private Db f;

    @BeforeEach
    void databases() throws SQLException, IOException {
        String name = UUID.randomUUID().toString();
        String figUrl = "jdbc:h2:mem:fig-" + name + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1";
        Flyway.configure().dataSource(figUrl, "sa", "").locations("filesystem:" + FLYWAY.toAbsolutePath()).load().migrate();
        fig = DriverManager.getConnection(figUrl, "sa", "");
        moodle = DriverManager.getConnection("jdbc:h2:mem:moodle-" + name + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1;NON_KEYWORDS=VALUE", "sa", "");
        try (Statement s = moodle.createStatement()) {
            s.execute(Files.readString(Path.of("src/test/resources/moodle-sample.sql")));
        }
        m = new Db(moodle);
        f = new Db(fig);
    }

    @AfterEach
    void close() throws SQLException {
        moodle.close();
        fig.close();
    }

    private Report migrate() throws SQLException {
        return Migrate.run(moodle, fig, "mdl_", false);
    }

    private static long missing(List<Verify.Result> results) {
        return results.stream().mapToLong(Verify.Result::missingRows).sum();
    }

    private static long extra(List<Verify.Result> results) {
        return results.stream().mapToLong(Verify.Result::extraRows).sum();
    }

    private static Verify.Result result(List<Verify.Result> results, String name) {
        return results.stream().filter(r -> r.name().equals(name)).findFirst().orElseThrow();
    }

    /** Removes every row of the new system (schema stays), as on an installation without the Flyway sample data. */
    private void emptyNewSystem() throws SQLException {
        try (Statement s = fig.createStatement()) {
            s.execute("SET REFERENTIAL_INTEGRITY FALSE");
            for (Db.Row t : f.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
                    + " AND table_type = 'BASE TABLE' AND table_name <> 'flyway_schema_history'")) {
                s.execute("DELETE FROM " + t.str("table_name"));
            }
            s.execute("SET REFERENTIAL_INTEGRITY TRUE");
        }
    }

    @Test
    void normal_everyKeptMoodleRowArrivesWithItsValues() throws SQLException {
        Report report = migrate();
        assertEquals(0, report.rejected(), report.table());
        List<Verify.Result> results = Verify.run(moodle, fig, "mdl_");
        assertEquals(0, missing(results), Verify.table(results));
        assertEquals(0, extra(results), Verify.table(results));
    }

    @Test
    void normal_intoAnEmptySystemEveryRowIsAddedWithItsValues() throws SQLException {
        // Without the Flyway sample data nothing can be adopted: every row must come from the import itself.
        emptyNewSystem();
        List<Verify.Result> before = Verify.run(moodle, fig, "mdl_");
        for (Verify.Result r : before) {
            assertEquals(r.moodleRows(), r.missingRows(), r.name() + " before the migration");
        }
        Report report = migrate();
        assertEquals(0, report.rejected(), report.table());
        List<Verify.Result> after = Verify.run(moodle, fig, "mdl_");
        assertEquals(0, missing(after), Verify.table(after));
        assertEquals(0, extra(after), Verify.table(after));
        Map<String, Long> sizes = Map.of("users", 8L, "courses", 3L, "enrolment methods", 9L, "user enrolments", 13L,
                "role assignments", 13L, "grade items", 2L, "grades", 3L, "submissions", 4L, "assignment grades", 3L,
                "course completions", 4L);
        sizes.forEach((entity, n) -> assertEquals(n, result(after, entity).figRows(), entity));
        // A few values read directly, without Verify.
        Db.Row admin = f.one("SELECT site_admin, password_hash, sample_account FROM idn_user WHERE username = 'admin'").orElseThrow();
        assertTrue(admin.bool("site_admin"));
        assertNull(admin.get("password_hash"));
        assertFalse(admin.bool("sample_account"));
        Db.Row a = f.one("SELECT a.max_grade, a.grade_pass, a.submission_drafts, a.reopen_method, a.completion, a.max_files,"
                + " a.max_bytes, i.source FROM asg_assignment a JOIN grd_item i ON i.id = a.grade_item_id").orElseThrow();
        assertEquals(100.0, a.dbl("max_grade"));
        assertEquals(50.0, a.dbl("grade_pass"));
        assertTrue(a.bool("submission_drafts"));
        assertEquals("UNTIL_PASS", a.str("reopen_method"));
        assertEquals("GRADE", a.str("completion"));
        assertEquals(1, a.integer("max_files"));
        assertEquals(1048576L, a.lng("max_bytes"));
        assertTrue(a.str("source").startsWith("assignment:"));
        assertEquals(1, f.count("SELECT COUNT(*) FROM grd_category WHERE aggregation = 'MEAN' AND parent_id IS NULL"));
        assertEquals("COMPLETE_FAIL", f.one("SELECT ac.state FROM adv_activity_completion ac JOIN idn_user u ON u.id = ac.user_id"
                + " WHERE u.username = 'student3'").orElseThrow().str("state"));
        assertEquals(0, migrate().changes(), "a second run into the empty system changes nothing either");
    }

    @Test
    void boundary_twoMoodleRowsWithTheSameNaturalKeyStayApart() throws SQLException {
        // A second assignment with the same name in CS101, and a second self enrolment instance in CS101.
        m.update("INSERT INTO mdl_assign (id, course, name, intro, allowsubmissionsfromdate, duedate, cutoffdate, submissiondrafts,"
                + " requiresubmissionstatement, grade, attemptreopenmethod, maxattempts, completionsubmit, teamsubmission, timemodified)"
                + " VALUES (2, 2, 'Assignment 1', 'Copy', 0, 0, 0, 0, 0, 10, 'manual', 1, 0, 0, 1795871895)");
        m.update("INSERT INTO mdl_course_modules (id, course, module, instance, completion, completiongradeitemnumber, availability,"
                + " deletioninprogress) VALUES (2, 2, 1, 2, 0, NULL, NULL, 0)");
        m.update("INSERT INTO mdl_enrol (id, enrol, courseid, status, roleid, enrolperiod, enrolstartdate, enrolenddate, password,"
                + " customint3, customint6) VALUES (21, 'self', 2, 0, 5, 0, 0, 0, 'key', 7, 1)");
        Report report = migrate();
        assertEquals(0, report.rejected(), report.table());
        assertEquals(2, f.count("SELECT COUNT(*) FROM asg_assignment WHERE name = 'Assignment 1'"));
        assertEquals(1, f.count("SELECT COUNT(*) FROM asg_assignment WHERE name = 'Assignment 1' AND max_grade = 10"));
        assertEquals(4, f.count("SELECT COUNT(*) FROM asg_submission s JOIN asg_assignment a ON a.id = s.assignment_id"
                + " WHERE a.max_grade = 100"), "the submissions stay with the first assignment");
        assertEquals(1, report.of("enrolment methods").skipped
                .get("a second self instance in one course (the new system has one per method)"));
        assertEquals(0, f.count("SELECT COUNT(*) FROM crs_enrol_method WHERE enrolment_key = 'key'"));
        assertEquals(0, migrate().changes());
        List<Verify.Result> results = Verify.run(moodle, fig, "mdl_");
        assertEquals(0, missing(results) + extra(results), Verify.table(results));
    }

    @Test
    void normal_weightsAndAggregationOfAWeightedMeanArrive() throws SQLException {
        // The course becomes a weighted mean with a sub-category "Labs" (weight 3) holding a manual item (weight 2).
        m.update("UPDATE mdl_grade_categories SET aggregation = 10 WHERE id = 1");
        m.update("INSERT INTO mdl_grade_categories (id, courseid, parent, depth, fullname, aggregation, keephigh, droplow,"
                + " aggregateonlygraded) VALUES (2, 2, 1, 2, 'Labs', 4, 2, 1, 1)");
        m.update("INSERT INTO mdl_grade_items (id, courseid, categoryid, itemname, itemtype, itemmodule, iteminstance, itemnumber,"
                + " grademin, grademax, gradepass, aggregationcoef, hidden, locked, sortorder) VALUES"
                + " (3, 2, NULL, NULL, 'category', NULL, 2, NULL, 0, 100, 0, 3, 0, 0, 3),"
                + " (4, 2, 2, 'Lab 1', 'manual', NULL, NULL, NULL, 0, 20, 10, 2, 1, 0, 4)");
        Report report = migrate();
        assertEquals(0, report.rejected(), report.table());
        Db.Row labs = f.one("SELECT aggregation, drop_low, keep_high FROM grd_category WHERE fullname = 'Labs'").orElseThrow();
        assertEquals("MIN", labs.str("aggregation"));
        assertEquals(1, labs.integer("drop_low"));
        assertEquals(0, labs.integer("keep_high"), "drop lowest wins (REQ-GRD-04)");
        assertEquals("WEIGHTED_MEAN", f.one("SELECT aggregation FROM grd_category WHERE parent_id IS NULL AND fullname = '?'")
                .orElseThrow().str("aggregation"));
        assertEquals(3.0, f.one("SELECT i.weight FROM grd_item i JOIN grd_category c ON c.id = i.category_id"
                + " WHERE i.itemtype = 'CATEGORY' AND c.fullname = 'Labs'").orElseThrow().dbl("weight"));
        // Lab 1 sits in Labs, a minimum, so its own weight does not count.
        Db.Row lab = f.one("SELECT weight, hidden, grade_pass FROM grd_item WHERE itemname = 'Lab 1'").orElseThrow();
        assertEquals(1.0, lab.dbl("weight"));
        assertTrue(lab.bool("hidden"));
        assertEquals(10.0, lab.dbl("grade_pass"));
        List<Verify.Result> results = Verify.run(moodle, fig, "mdl_");
        assertEquals(0, missing(results) + extra(results), Verify.table(results));
    }

    @Test
    void normal_verifyNoticesWhatTheSampleDataDoesDifferently() throws SQLException {
        // Before the migration the new system holds its own Flyway sample data. It differs from Moodle in places,
        // for example Moodle keeps the sample submissions as drafts; Verify must see that.
        List<Verify.Result> before = Verify.run(moodle, fig, "mdl_");
        assertEquals(4, result(before, "submissions").missingRows(), Verify.table(before));
        assertTrue(missing(before) > 0);
        migrate();
        assertEquals(0, missing(Verify.run(moodle, fig, "mdl_")));
    }

    @Test
    void normal_runningItAgainChangesNothing() throws SQLException {
        migrate();
        long users = f.count("SELECT COUNT(*) FROM idn_user");
        long enrolments = f.count("SELECT COUNT(*) FROM crs_user_enrolment");
        Report again = migrate();
        assertEquals(0, again.changes(), again.table());
        assertEquals(users, f.count("SELECT COUNT(*) FROM idn_user"));
        assertEquals(enrolments, f.count("SELECT COUNT(*) FROM crs_user_enrolment"));
    }

    @Test
    void normal_sampleRowsAreAdoptedAndDataOnlyInTheNewSystemStays() throws SQLException {
        long teacher1 = f.id("SELECT id FROM idn_user WHERE username = 'teacher1'").orElseThrow();
        long cs101 = f.id("SELECT id FROM crs_course WHERE shortname = 'CS101'").orElseThrow();
        long credits = f.count("SELECT COUNT(*) FROM adv_course_credit");
        migrate();
        // Same ids: the advisors, credits, prerequisites and curriculum of the new system still point at them.
        assertEquals(teacher1, f.id("SELECT id FROM idn_user WHERE username = 'teacher1'").orElseThrow());
        assertEquals(cs101, f.id("SELECT id FROM crs_course WHERE shortname = 'CS101'").orElseThrow());
        assertEquals(credits, f.count("SELECT COUNT(*) FROM adv_course_credit"));
        assertEquals(5, f.count("SELECT COUNT(*) FROM adv_advisor WHERE advisor_id = ?", teacher1));
        assertEquals(cs101, f.one("SELECT course_id FROM pln_course WHERE code = 'CS101'").orElseThrow().lng("course_id"));
        assertEquals(1, f.count("SELECT COUNT(*) FROM adv_course_prerequisite"));
        // Sample accounts keep their flag, so they still get SAMPLE_USER_PASSWORD.
        assertEquals(8, f.count("SELECT COUNT(*) FROM idn_user WHERE sample_account = TRUE"));
    }

    @Test
    void normal_aChangeInMoodleIsCarriedOverOnTheNextRun() throws SQLException {
        migrate();
        m.update("UPDATE mdl_user SET firstname = 'Ayşe' WHERE username = 'teacher1'");
        m.update("UPDATE mdl_assign_grades SET grade = 55 WHERE userid = (SELECT id FROM mdl_user WHERE username = 'student3')");
        Report again = migrate();
        assertEquals(1, again.of("users").updated);
        assertEquals(1, again.of("assignment grades").updated);
        assertEquals(2, again.changes(), again.table());
        assertEquals("Ayşe", f.one("SELECT firstname FROM idn_user WHERE username = 'teacher1'").orElseThrow().str("firstname"));
    }

    @Test
    void normal_aNewMoodleAccountComesWithoutPassword() throws SQLException {
        m.update("INSERT INTO mdl_user (id, username, firstname, lastname, email, suspended, deleted, timecreated, auth, mnethostid)"
                + " VALUES (50, 'Student6', 'Deniz', 'Aydin', 'student6@example.com', 1, 0, 1795871895, 'manual', 1)");
        migrate();
        Db.Row u = f.one("SELECT password_hash, sample_account, suspended, site_admin FROM idn_user WHERE username = 'student6'").orElseThrow();
        assertNull(u.get("password_hash"));
        assertFalse(u.bool("sample_account"));
        assertTrue(u.bool("suspended"));
        assertFalse(u.bool("site_admin"));
    }

    @Test
    void boundary_whatTheNewSystemDoesNotHaveIsLeftOutWithAReason() throws SQLException {
        m.update("INSERT INTO mdl_user (id, username, firstname, lastname, email, suspended, deleted, timecreated, auth, mnethostid)"
                + " VALUES (51, 'old@example.com.1795871895', 'Old', 'User', '', 0, 1, 0, 'manual', 1)");
        m.update("INSERT INTO mdl_enrol (id, enrol, courseid, status, roleid, enrolperiod, enrolstartdate, enrolenddate, password,"
                + " customint3, customint6) VALUES (20, 'cohort', 2, 0, 5, 0, 0, 0, NULL, NULL, NULL)");
        Report report = migrate();
        assertEquals(0, report.rejected());
        assertEquals(1, report.of("users").skipped.get("deleted in Moodle (username and email are already overwritten there)"));
        assertEquals(1, report.of("users").skipped.get("the guest account (the new system has guest access without an account)"));
        assertEquals(1, report.of("courses").skipped.get("the site front page (Moodle stores it as course 1)"));
        assertEquals(1, report.of("enrolment methods").skipped.get("enrolment plugin 'cohort' is not part of the new system"));
        assertEquals(4, report.of("grades").skipped.get("course and category totals (Moodle caches them; the new system calculates them)"));
        assertEquals(0, f.count("SELECT COUNT(*) FROM idn_user WHERE username LIKE 'old%'"));
    }

    @Test
    void invalid_aRowTheNewSchemaRejectsRollsEverythingBack() throws SQLException {
        // A course that ends before it starts breaks crs_course_dates; the whole migration must leave nothing behind.
        m.update("INSERT INTO mdl_course (id, category, fullname, shortname, idnumber, startdate, enddate, visible, showgrades,"
                + " timecreated, format) VALUES (9, 2, 'Broken', 'BROKEN', '', 1800000000, 1790000000, 1, 1, 1795871895, 'topics')");
        Report report = migrate();
        assertEquals(1, report.rejected(), report.table());
        assertTrue(report.of("courses").skipped.keySet().stream().anyMatch(k -> k.startsWith("rejected:")));
        assertEquals(0, f.count("SELECT COUNT(*) FROM crs_course WHERE shortname = 'BROKEN'"));
        assertEquals(0, f.count("SELECT COUNT(*) FROM crs_category WHERE name = 'Category 1'"), "nothing else was saved either");
        assertEquals(0, f.count("SELECT COUNT(*) FROM mig_id_map"));
    }

    @Test
    void invalid_aDryRunSavesNothing() throws SQLException {
        Report report = Migrate.run(moodle, fig, "mdl_", true);
        assertTrue(report.changes() > 0);
        assertEquals("SUBMITTED", f.one("SELECT MIN(status) AS s FROM asg_submission").orElseThrow().str("s"));
        assertEquals(0, f.count("SELECT COUNT(*) FROM mig_id_map"));
    }
}
