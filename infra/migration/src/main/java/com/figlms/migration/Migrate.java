package com.figlms.migration;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;

/**
 * The migration command: {@code ./mvnw -q compile exec:java} (in infra/migration), or {@code migrate.sh}.
 * With {@code --dry-run} it migrates in a transaction and rolls it back, so it only prints what it would do.
 * With {@code --expect-no-changes} it fails when it would add or update anything: run right after a migration, this
 * shows that running it again duplicates nothing.
 */
public final class Migrate {

    private Migrate() {
    }

    public static void main(String[] args) throws SQLException {
        boolean expectNoChanges = List.of(args).contains("--expect-no-changes");
        boolean dryRun = expectNoChanges || List.of(args).contains("--dry-run");
        Settings settings = Settings.fromEnvironment();
        System.out.println("Moodle:     " + settings.moodleUrl() + " (read only)");
        System.out.println("New system: " + settings.figUrl() + (dryRun ? " (dry run, rolled back)" : ""));
        try (Connection moodle = settings.moodle(); Connection fig = settings.fig()) {
            Report report = run(moodle, fig, settings.prefix(), dryRun);
            System.out.println();
            System.out.print(report.table());
            if (report.rejected() > 0) {
                System.out.println();
                System.out.println(report.rejected() + " row(s) were rejected by the new schema; nothing was saved.");
                System.exit(1);
            }
            if (expectNoChanges && report.changes() > 0) {
                System.out.println();
                System.out.println("Running the migration again would add or update " + report.changes() + " row(s).");
                System.exit(2);
            }
            System.out.println();
            System.out.println(expectNoChanges ? "Running the migration again changes nothing."
                    : dryRun ? "Dry run: nothing was saved." : "Migration saved.");
        }
    }

    /**
     * Migrates in one transaction of the new system's database. Rows the new schema rejects are reported; when there
     * are any, everything is rolled back, so a half migration is never left behind.
     */
    static Report run(Connection moodle, Connection fig, String prefix, boolean dryRun) throws SQLException {
        boolean autoCommit = fig.getAutoCommit();
        fig.setAutoCommit(false);
        Report report = new Report();
        try {
            new MoodleImport(new Db(moodle), new Db(fig), report, prefix).run();
            if (dryRun || report.rejected() > 0) {
                fig.rollback();
            } else {
                fig.commit();
            }
            return report;
        } catch (RuntimeException | SQLException e) {
            fig.rollback();
            throw e;
        } finally {
            fig.setAutoCommit(autoCommit);
        }
    }
}
