package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.figlms.goldenmaster.FigBackendClient;
import com.figlms.goldenmaster.FigBackendClient.FilePart;
import com.figlms.goldenmaster.FigBackendClient.Response;
import org.junit.jupiter.api.DisplayName;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static com.figlms.goldenmaster.rules.Fig.outcome;
import static com.figlms.goldenmaster.rules.Fig.permitted;
import static com.figlms.goldenmaster.rules.Fig.success;

/**
 * Files (REQ-FIL-01..06, docs/srs/modules/files.md). The Moodle side is moodle/files.php. Both sides use the files of
 * assignment submissions. What the API does not show (the content hash, the unique constraint, the content on disk)
 * is read from the new system's database and files root: {@code POSTGRES_*} and {@code FIG_FILES_ROOT}, the settings
 * the backend runs with.
 */
@DisplayName("Golden master: files rules, Moodle vs new system")
class FilesRulesGoldenMasterTest extends RuleGoldenMasterTest {

    private static final String RUN = HexFormat.of().formatHex(new SecureRandom().generateSeed(8));

    @Override
    String module() {
        return "files";
    }

    @Override
    String title() {
        return "Files (REQ-FIL-01..06)";
    }

    /** Bytes unique to this run, as fig_bytes(). */
    private static byte[] bytes(String label) {
        return ("golden " + label + " " + RUN).getBytes(StandardCharsets.UTF_8);
    }

    /** An assignment with file submissions (5 files) and its students, as fig_file_setup(). */
    static final class F {
        final Fig fig;
        final AssignmentRulesGoldenMasterTest.A a;
        final Map<String, String> users = new LinkedHashMap<>();

        F(Fig fig, String base, Map<String, Object> settings, String... students) {
            this.fig = fig;
            Map<String, Object> body = new LinkedHashMap<>(Map.of("onlineTextEnabled", false, "fileEnabled", true,
                    "maxFiles", 5));
            body.putAll(settings);
            a = new AssignmentRulesGoldenMasterTest.A(fig, base, body);
            for (String s : students) {
                users.put(s, a.student("gm" + s));
            }
        }

        /** Saves {@code files} (name -> bytes) into the student's submission and removes {@code remove}. */
        Response save(String student, Map<String, byte[]> files, List<Long> remove) {
            String user = users.get(student);
            List<FilePart> parts = new ArrayList<>();
            files.forEach((name, content) -> parts.add(new FilePart("files", name, content)));
            Map<String, String> fields = new LinkedHashMap<>();
            if (!remove.isEmpty()) {
                fields.put("removeFileIds", remove.stream().map(String::valueOf).collect(Collectors.joining(",")));
            }
            return fig.api.multipart("/api/assignment/assignments/" + a.id + "/submission", fields, parts, user,
                    fig.password(user));
        }

        /** fig_store(): stores one file, replacing a file of the same name. Returns the new file's id. */
        long store(String student, String name, byte[] content) {
            fig.ok(save(student, Map.of(name, content), List.of()), "Saving " + name);
            return id(student, name);
        }

        JsonNode files(String student) {
            return a.statusOf(users.get(student)).path("files");
        }

        long id(String student, String name) {
            for (JsonNode f : files(student)) {
                if (f.path("filename").asText().equals(name)) {
                    return f.path("id").asLong();
                }
            }
            throw new IllegalStateException(name + " is not in the submission of " + student);
        }

        /** The content as {@code viewer} downloads it, or null when refused. */
        byte[] download(String viewer, long fileId) {
            return fig.api.download("/api/files/" + fileId, viewer, viewer == null ? null : fig.password(viewer));
        }

        boolean mayDownload(String viewer, long fileId) {
            return download(viewer, fileId) != null;
        }

        /** Removes the file by saving the submission without it (with another file, so the submission is not empty). */
        void delete(String student, long fileId) {
            fig.ok(save(student, Map.of("filler-" + fileId + ".txt", bytes("filler " + fileId)), List.of(fileId)),
                    "Removing a file");
        }
    }

    // ---- what the API does not show ----

    private static Connection db() throws SQLException {
        String url = "jdbc:postgresql://" + FigBackendClient.setting("POSTGRES_HOST", "localhost") + ":"
                + FigBackendClient.setting("POSTGRES_PORT", "5432") + "/" + FigBackendClient.setting("POSTGRES_DB", "fig");
        return DriverManager.getConnection(url, FigBackendClient.setting("POSTGRES_USER", "fig"),
                FigBackendClient.setting("POSTGRES_PASSWORD", ""));
    }

    private static String hash(long fileId) throws SQLException {
        try (Connection c = db(); PreparedStatement q = c.prepareStatement("SELECT content_hash FROM fil_file WHERE id = ?")) {
            q.setLong(1, fileId);
            try (ResultSet rs = q.executeQuery()) {
                if (!rs.next()) {
                    throw new IllegalStateException("No fil_file row " + fileId);
                }
                return rs.getString(1);
            }
        }
    }

    /** Is the content stored at {@code <root>/ab/cd/<hash>}? The root is the backend's {@code FIG_FILES_ROOT}. */
    private static boolean onDisk(String hash) {
        String root = FigBackendClient.setting("FIG_FILES_ROOT", "");
        if (root.isEmpty()) {
            throw new IllegalStateException("FIG_FILES_ROOT is not set: the test needs the backend's files root");
        }
        return Files.isRegularFile(Path.of(root, hash.substring(0, 2), hash.substring(2, 4), hash));
    }

    /** Inserts a copy of the row in a transaction that is rolled back: does the database itself refuse it? */
    private static boolean duplicateRejected(long fileId) throws SQLException {
        try (Connection c = db()) {
            c.setAutoCommit(false);
            try (PreparedStatement insert = c.prepareStatement("""
                    INSERT INTO fil_file (component, area, item_id, filename, mimetype, size_bytes, content_hash, user_id, time_created)
                    SELECT component, area, item_id, filename, mimetype, size_bytes, content_hash, user_id, time_created
                    FROM fil_file WHERE id = ?""")) {
                insert.setLong(1, fileId);
                insert.executeUpdate();
                return false;
            } catch (SQLException e) {
                if ("23505".equals(e.getSQLState()) && e.getMessage().contains("fil_file_name_uq")) {
                    return true;
                }
                throw e;
            } finally {
                c.rollback();
            }
        }
    }

    /** The name the uploaded file gets, as fig_upload_name(); a new student each time, as a new draft area. */
    private static Map<String, Object> uploadName(F f, String student, String name) {
        Response r = f.save(student, Map.of(name, bytes("upload")), List.of());
        if (!Fig.accepted(r)) {
            return outcome("stored", false);
        }
        return outcome("stored", true, "name", f.files(student).get(0).path("filename").asText());
    }

    private static long maxUploadBytes(Fig fig, long maxBytes) {
        F f = new F(fig, "GMMAX" + maxBytes, Map.of("maxBytes", maxBytes));
        return fig.ok(fig.admin("GET", "/api/assignment/assignments/" + f.a.id, null), "Assignment")
                .path("maxUploadBytes").asLong();
    }

    @Override
    void scenarios(Map<String, Scenario> s) {
        // REQ-FIL-01 content-addressed storage
        s.put("REQ-FIL-01-normal", fig -> {
            F f = new F(fig, "GMHASH1", Map.of(), "a", "b");
            long one = f.store("a", "one.txt", bytes("same"));
            long two = f.store("b", "two.txt", bytes("same"));
            return outcome("sameHash", hash(one).equals(hash(two)), "contentOnDisk", onDisk(hash(one)),
                    "bothRead", Arrays.equals(f.download(f.users.get("a"), one), bytes("same"))
                            && Arrays.equals(f.download(f.users.get("b"), two), bytes("same")));
        });
        s.put("REQ-FIL-01-boundary", fig -> {
            F f = new F(fig, "GMHASH2", Map.of(), "a");
            long one = f.store("a", "one.txt", bytes("x1"));
            long two = f.store("a", "two.txt", bytes("x2"));
            return outcome("sameHash", hash(one).equals(hash(two)));
        });
        s.put("REQ-FIL-01-invalid", fig -> {
            F f = new F(fig, "GMHASH3", Map.of(), "a", "b");
            f.store("a", "one.txt", bytes("shared"));
            long two = f.store("b", "two.txt", bytes("shared"));
            f.store("a", "one.txt", bytes("changed"));
            return outcome("otherUnchanged", Arrays.equals(f.download(f.users.get("b"), two), bytes("shared")));
        });
        s.put("REQ-FIL-01-unauthorized", fig -> {
            F f = new F(fig, "GMHASH4", Map.of(), "a", "b");
            f.store("a", "mine.txt", bytes("same"));
            long theirs = f.store("b", "theirs.txt", bytes("same"));
            return outcome("mayRead", f.mayDownload(f.users.get("a"), theirs));
        });

        // REQ-FIL-02 one file per name and place
        s.put("REQ-FIL-02-normal", fig -> {
            F f = new F(fig, "GMNAME1", Map.of(), "a");
            f.store("a", "a.txt", bytes("first"));
            long second = f.store("a", "a.txt", bytes("second"));
            return outcome("files", f.files("a").size(),
                    "secondContent", Arrays.equals(f.download(f.users.get("a"), second), bytes("second")));
        });
        s.put("REQ-FIL-02-boundary", fig -> {
            F f = new F(fig, "GMNAME2", Map.of(), "a", "b");
            f.store("a", "a.txt", bytes("a"));
            f.store("b", "a.txt", bytes("b"));
            return outcome("filesOfA", f.files("a").size(), "filesOfB", f.files("b").size());
        });
        s.put("REQ-FIL-02-invalid", fig -> {
            F f = new F(fig, "GMNAME3", Map.of(), "a");
            return outcome("duplicateRejected", duplicateRejected(f.store("a", "a.txt", bytes("a"))));
        });
        s.put("REQ-FIL-02-unauthorized", fig -> {
            // The API has no way to name another student's submission; the nearest try is to remove their file by id.
            F f = new F(fig, "GMNAME4", Map.of(), "a", "b");
            long theirs = f.store("b", "a.txt", bytes("theirs"));
            f.save("a", Map.of("a.txt", bytes("mine")), List.of(theirs));
            return outcome("mayEditOther", f.files("b").isEmpty(),
                    "otherUnchanged", Arrays.equals(f.download(f.users.get("b"), theirs), bytes("theirs")));
        });

        // REQ-FIL-03 content is removed only when unused
        s.put("REQ-FIL-03-normal", fig -> {
            F f = new F(fig, "GMDEL1", Map.of(), "a", "b");
            long one = f.store("a", "one.txt", bytes("shared"));
            long two = f.store("b", "two.txt", bytes("shared"));
            f.delete("a", one);
            return outcome("contentOnDisk", onDisk(hash(two)),
                    "otherReads", Arrays.equals(f.download(f.users.get("b"), two), bytes("shared")));
        });
        s.put("REQ-FIL-03-boundary", fig -> {
            // Bytes no other scenario stores: the new system keeps the files of earlier scenarios.
            F f = new F(fig, "GMDEL2", Map.of(), "a", "b");
            long one = f.store("a", "one.txt", bytes("last"));
            long two = f.store("b", "two.txt", bytes("last"));
            String hash = hash(two);
            f.delete("a", one);
            f.delete("b", two);
            return outcome("contentOnDisk", onDisk(hash));
        });
        s.put("REQ-FIL-03-invalid", fig -> {
            F f = new F(fig, "GMDEL3", Map.of(), "a");
            String old = hash(f.store("a", "a.txt", bytes("old")));
            String fresh = hash(f.store("a", "a.txt", bytes("new")));
            return outcome("oldContentOnDisk", onDisk(old), "newContentOnDisk", onDisk(fresh));
        });
        s.put("REQ-FIL-03-unauthorized", fig -> {
            F f = new F(fig, "GMDEL4", Map.of(), "a", "b");
            long theirs = f.store("b", "theirs.txt", bytes("theirs"));
            // A student can only change their own submission; removing the other's file id there does nothing.
            f.save("a", Map.of("mine.txt", bytes("mine")), List.of(theirs));
            int left = f.files("b").size();
            return outcome("mayDeleteOther", left == 0, "otherFileStays", left == 1);
        });

        // REQ-FIL-04 safe file names
        s.put("REQ-FIL-04-normal", fig -> uploadName(new F(fig, "GMSAFE1", Map.of(), "a"), "a", "My report (final) 2.txt"));
        s.put("REQ-FIL-04-boundary", fig -> {
            F f = new F(fig, "GMSAFE2", Map.of(), "path", "characters");
            return outcome("path", uploadName(f, "path", "../../etc/passwd"),
                    "characters", uploadName(f, "characters", "a<b>c:d|e\"f'g`h&i\\j.txt"));
        });
        s.put("REQ-FIL-04-invalid", fig -> uploadName(new F(fig, "GMSAFE3", Map.of(), "a"), "a", ".."));
        s.put("REQ-FIL-04-unauthorized", fig -> {
            F f = new F(fig, "GMSAFE4", Map.of(), "a");
            fig.ok(f.save("a", Map.of("../../../moodledata/evil.txt", bytes("escape")), List.of()), "Saving");
            JsonNode files = f.files("a");
            return outcome("filesInSubmission", files.size(), "name", files.get(0).path("filename").asText());
        });

        // REQ-FIL-05 protected download
        s.put("REQ-FIL-05-normal", fig -> {
            F f = new F(fig, "GMDL1", Map.of(), "a");
            long id = f.store("a", "a.txt", bytes("a"));
            return outcome("owner", f.mayDownload(f.users.get("a"), id),
                    "teacher", f.mayDownload(f.a.teacher("editingteacher"), id));
        });
        s.put("REQ-FIL-05-boundary", fig -> {
            F f = new F(fig, "GMDL2", Map.of(), "a");
            long id = f.store("a", "a.txt", bytes("a"));
            fig.suspendEnrolment(f.users.get("a"), f.a.course);
            return outcome("owner", f.mayDownload(f.users.get("a"), id));
        });
        s.put("REQ-FIL-05-invalid", fig -> {
            Response r = fig.admin("GET", "/api/files/999999999", null);
            if (!success(r) && !"FILE_NOT_FOUND".equals(r.body() == null ? null : r.body().path("error").asText())) {
                throw new IllegalStateException("Expected 404 FILE_NOT_FOUND, got " + r.status() + " " + r.body());
            }
            return outcome("found", success(r));
        });
        s.put("REQ-FIL-05-unauthorized", fig -> {
            F f = new F(fig, "GMDL4", Map.of(), "a", "b");
            long id = f.store("a", "a.txt", bytes("a"));
            String teacher = fig.user("gmteacher");
            fig.enrol(teacher, fig.course("GMDL4B"), "editingteacher");
            return outcome("otherStudent", f.mayDownload(f.users.get("b"), id),
                    "teacherOfAnotherCourse", f.mayDownload(teacher, id),
                    "notLoggedIn", f.mayDownload(null, id));
        });

        // REQ-FIL-06 upload limit (site limit fig.files.max-bytes, 20 MB by default)
        s.put("REQ-FIL-06-normal", fig -> outcome("maxBytes", maxUploadBytes(fig, 0)));
        s.put("REQ-FIL-06-boundary", fig -> outcome("below", maxUploadBytes(fig, 1000),
                "above", maxUploadBytes(fig, 100L * 1024 * 1024)));
        s.put("REQ-FIL-06-invalid", fig -> {
            F f = new F(fig, "GMMAX3", Map.of("maxBytes", 1000), "a");
            Response r = f.save("a", Map.of("big.txt", "x".repeat(2000).getBytes(StandardCharsets.UTF_8)), List.of());
            if (!success(r) && r.status() != 413) {
                throw new IllegalStateException("Expected 413 FILE_TOO_LARGE, got " + r.status() + " " + r.body());
            }
            return outcome("stored", success(r));
        });
        s.put("REQ-FIL-06-unauthorized", fig -> {
            F f = new F(fig, "GMMAX4", Map.of(), "a");
            return outcome("allowed", permitted(fig.as(f.users.get("a"), "PUT", "/api/assignment/assignments/" + f.a.id,
                    Map.of("maxBytes", 1))));
        });
    }
}
