package com.figlms.migration;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;

/**
 * Connection settings, from the environment or else from {@code infra/.env} (the file the Moodle stack uses):
 *
 * <ul>
 * <li>Moodle: {@code MOODLE_DB_HOST} (localhost), {@code MOODLE_DB_PORT} (55434, published by docker-compose.yml),
 * {@code MOODLE_DB_NAME} (moodle), {@code MOODLE_DB_USER} (moodle), {@code MOODLE_DB_PASSWORD},
 * {@code MOODLE_DB_PREFIX} (mdl_).</li>
 * <li>New system: {@code POSTGRES_HOST} (localhost), {@code POSTGRES_PORT} (55435), {@code POSTGRES_DB} (fig),
 * {@code POSTGRES_USER} (fig), {@code POSTGRES_PASSWORD}, the same variables the backend reads. Without them the
 * port and password of the {@code fig-db} service of docker-compose.yml are used ({@code FIG_DB_PORT},
 * {@code FIG_DB_PASSWORD} of {@code infra/.env}).</li>
 * </ul>
 */
record Settings(String moodleUrl, String moodleUser, String moodlePassword, String prefix, String figUrl, String figUser,
        String figPassword) {

    static Settings fromEnvironment() {
        Map<String, String> file = readEnvFile();
        return new Settings(
                "jdbc:postgresql://" + get("MOODLE_DB_HOST", file, "localhost") + ":" + get("MOODLE_DB_PORT", file, "55434")
                        + "/" + get("MOODLE_DB_NAME", file, "moodle"),
                get("MOODLE_DB_USER", file, "moodle"), get("MOODLE_DB_PASSWORD", file, ""), get("MOODLE_DB_PREFIX", file, "mdl_"),
                "jdbc:postgresql://" + get("POSTGRES_HOST", file, "localhost") + ":" + get("POSTGRES_PORT", file, get("FIG_DB_PORT", file, "55435")) + "/"
                        + get("POSTGRES_DB", file, "fig"),
                get("POSTGRES_USER", file, "fig"), get("POSTGRES_PASSWORD", file, get("FIG_DB_PASSWORD", file, "")));
    }

    Connection moodle() throws SQLException {
        Connection c = DriverManager.getConnection(moodleUrl, moodleUser, moodlePassword);
        c.setReadOnly(true);
        return c;
    }

    Connection fig() throws SQLException {
        return DriverManager.getConnection(figUrl, figUser, figPassword);
    }

    private static String get(String name, Map<String, String> file, String fallback) {
        String v = System.getenv(name);
        if (v == null || v.isEmpty()) {
            v = file.get(name);
        }
        return v == null || v.isEmpty() ? fallback : v;
    }

    /** Reads KEY=value lines of infra/.env, looked up from the working directory upwards. */
    private static Map<String, String> readEnvFile() {
        Map<String, String> values = new HashMap<>();
        for (Path dir = Path.of("").toAbsolutePath(); dir != null; dir = dir.getParent()) {
            Path env = dir.resolve("infra").resolve(".env");
            if (Files.isRegularFile(env)) {
                try {
                    for (String line : Files.readAllLines(env)) {
                        int eq = line.indexOf('=');
                        if (!line.isBlank() && !line.startsWith("#") && eq > 0) {
                            values.put(line.substring(0, eq).trim(), line.substring(eq + 1).trim());
                        }
                    }
                } catch (IOException e) {
                    throw new IllegalStateException("Cannot read " + env, e);
                }
                break;
            }
        }
        return values;
    }
}
