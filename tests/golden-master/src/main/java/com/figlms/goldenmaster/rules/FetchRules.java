package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Runs the rule scenarios inside the Docker Moodle and saves Moodle's answers to {@code snapshots/rules/<module>.json}.
 *
 * <pre>
 * ./mvnw -q compile exec:java -Dexec.mainClass=com.figlms.goldenmaster.rules.FetchRules              (all modules)
 * ./mvnw -q compile exec:java -Dexec.mainClass=com.figlms.goldenmaster.rules.FetchRules -Dexec.args=identity
 * </pre>
 *
 * Every scenario runs in a database transaction that Moodle rolls back, so Moodle's data stays as it was.
 */
public final class FetchRules {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    /** FIG_RESULTS_MARKER of moodle/lib.php: the JSON results follow it. */
    static final String RESULTS_MARKER = "=== fig golden master results ===";

    private FetchRules() {
    }

    public static void main(String[] args) throws IOException, InterruptedException {
        List<String> modules = args.length == 0 ? RuleScenario.MODULES : List.of(args);
        Path compose = composeFile();
        for (String module : modules) {
            if (!RuleScenario.MODULES.contains(module)) {
                throw new IllegalArgumentException("Unknown module " + module + "; known: " + RuleScenario.MODULES);
            }
            JsonNode answers = run(compose, module);
            for (JsonNode answer : answers) {
                if (answer.path("moodle").has("exception")) {
                    System.out.println("  note: " + answer.path("id").asText() + " ended with an exception in Moodle: "
                            + answer.path("moodle").path("exception").asText());
                }
            }
            Path file = RuleScenario.snapshots().save(module, answers);
            System.out.println(module + ": " + answers.size() + " scenarios -> " + file);
        }
    }

    private static JsonNode run(Path compose, String module) throws IOException, InterruptedException {
        Path out = Files.createTempFile("fig-rules-" + module, ".json");
        Process process = new ProcessBuilder("docker", "compose", "-f", compose.toString(), "exec", "-T", "-u", "www-data",
                "moodle", "php", "/opt/fig/golden/run.php", module)
                .redirectOutput(out.toFile())
                .redirectError(ProcessBuilder.Redirect.DISCARD) // Moodle writes its own log lines to stderr
                .start();
        if (!process.waitFor(10, TimeUnit.MINUTES) || process.exitValue() != 0) {
            throw new IllegalStateException("The scenarios of " + module + " failed in Moodle (exit "
                    + (process.isAlive() ? "timeout" : process.exitValue()) + "). Is the Moodle of infra/ running? Output: "
                    + Files.readString(out, StandardCharsets.UTF_8));
        }
        String text = Files.readString(out, StandardCharsets.UTF_8);
        Files.deleteIfExists(out);
        int start = text.indexOf(RESULTS_MARKER);
        if (start < 0) {
            throw new IllegalStateException("Moodle gave no scenario results for " + module + ": " + text);
        }
        return MAPPER.readTree(text.substring(start + RESULTS_MARKER.length()));
    }

    /** {@code infra/docker-compose.yml} of the nearest folder (working directory or a parent) that has one. */
    private static Path composeFile() {
        for (Path dir = Path.of("").toAbsolutePath(); dir != null; dir = dir.getParent()) {
            Path file = dir.resolve("infra").resolve("docker-compose.yml");
            if (Files.isRegularFile(file)) {
                return file;
            }
        }
        throw new IllegalStateException("infra/docker-compose.yml not found from " + Path.of("").toAbsolutePath());
    }
}
