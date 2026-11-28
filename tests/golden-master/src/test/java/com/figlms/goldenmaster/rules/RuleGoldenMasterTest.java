package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.figlms.goldenmaster.FigBackendClient;
import com.figlms.goldenmaster.JsonDiff;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import org.junit.jupiter.api.TestInstance;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.fail;

/**
 * Golden master of one module's preserved rules: every scenario Moodle answered ({@code snapshots/rules/<module>.json})
 * is run against the new system and the two outcomes are compared. A scenario without a new-system side, or a
 * new-system side without a Moodle answer, fails too, so neither side can silently lose a scenario.
 *
 * Every preserved rule of the module's SRS file must have the four kinds of scenario.
 *
 * <p>Writes {@code target/golden-master/rules-<module>.md}. Needs the running new system; without it the tests are skipped,
 * unless {@code -Dgolden.requireBackend=true} (CI), where they fail.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
abstract class RuleGoldenMasterTest {

    /** The new system's side of one scenario: does the same as the Moodle scenario and returns the outcome. */
    @FunctionalInterface
    interface Scenario {
        Object run(Fig fig) throws Exception;
    }

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final ObjectMapper COMPACT = new ObjectMapper().enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS);

    private final List<String[]> report = new ArrayList<>();

    /** The module's name, as in {@code moodle/<module>.php}. */
    abstract String module();

    /** One line per module for the summary, e.g. "Identity (REQ-IDN-01..07)". */
    abstract String title();

    /** Registers the new system's side of every scenario under its id ({@code REQ-XXX-NN-kind}). */
    abstract void scenarios(Map<String, Scenario> scenarios);

    /**
     * For the scenarios of kind {@code bugfix}: the result the new system must give instead of Moodle's. Such a scenario
     * passes (FIXED) when Moodle's snapshot still differs from it, so the bug is shown, and the new system gives it.
     */
    Map<String, Object> fixes() {
        return Map.of();
    }

    @TestFactory
    Stream<DynamicTest> sameAsMoodle() {
        FigBackendClient api = FigBackendClient.fromEnvironment();
        if (!api.isUp()) {
            String message = "The new system is not running at " + api.baseUrl()
                    + ". Start it first, or run ./run-all.sh (see tests/golden-master/README.md).";
            if (Boolean.getBoolean("golden.requireBackend")) {
                fail(message);
            }
            Assumptions.abort(message);
        }
        Map<String, Scenario> implemented = new LinkedHashMap<>();
        scenarios(implemented);
        List<RuleScenario> moodle = RuleScenario.load(module());
        List<DynamicTest> tests = new ArrayList<>();
        TreeSet<String> answered = new TreeSet<>();
        for (RuleScenario scenario : moodle) {
            answered.add(scenario.id());
            tests.add(DynamicTest.dynamicTest(scenario.id() + ": " + scenario.title(),
                    () -> compare(api, scenario, implemented.get(scenario.id()))));
        }
        tests.add(DynamicTest.dynamicTest("every preserved rule has the four kinds of scenario",
                () -> everyRuleCovered(answered)));
        for (String id : implemented.keySet()) {
            if (!answered.contains(id)) {
                tests.add(DynamicTest.dynamicTest(id + ": no Moodle answer", () -> {
                    report.add(new String[] {id, "?", "(no Moodle answer)", "–", "–", "MISSING"});
                    fail("Scenario " + id + " has a new-system side but no Moodle answer in snapshots/rules/" + module()
                            + ".json. Fetch again (FetchRules) or remove it.");
                }));
            }
        }
        return tests.stream();
    }

    static final List<String> KINDS = List.of("normal", "boundary", "invalid", "unauthorized");
    private static final java.util.regex.Pattern PRESERVED =
            java.util.regex.Pattern.compile("^\\|\\s*(REQ-[A-Z]+-\\d+)\\s*\\|\\s*preserved\\s*\\|",
                    java.util.regex.Pattern.CASE_INSENSITIVE);

    /** The module's SRS file ({@code docs/srs/modules/<module>.md}), or null when the module has no preserved rules. */
    String srsFile() {
        return "docs/srs/modules/" + module() + ".md";
    }

    private void everyRuleCovered(java.util.Set<String> answered) throws IOException {
        if (srsFile() == null) {
            return;
        }
        Path dir = Path.of("").toAbsolutePath();
        while (dir != null && !Files.isRegularFile(dir.resolve(srsFile()))) {
            dir = dir.getParent();
        }
        if (dir == null) {
            fail(srsFile() + " not found in the working directory or a parent");
        }
        List<String> missing = new ArrayList<>();
        int rules = 0;
        for (String line : Files.readAllLines(dir.resolve(srsFile()), StandardCharsets.UTF_8)) {
            java.util.regex.Matcher m = PRESERVED.matcher(line);
            if (m.find()) {
                rules++;
                for (String kind : KINDS) {
                    if (!answered.contains(m.group(1) + "-" + kind)) {
                        missing.add(m.group(1) + "-" + kind);
                    }
                }
            }
        }
        if (rules == 0) {
            fail("No preserved rule found in " + srsFile());
        }
        if (!missing.isEmpty()) {
            fail("Preserved rules of " + srsFile() + " without a scenario: " + missing);
        }
    }

    private void compare(FigBackendClient api, RuleScenario scenario, Scenario newSystem) throws Exception {
        String expected = COMPACT.writeValueAsString(COMPACT.treeToValue(scenario.moodle(), Object.class));
        if (newSystem == null) {
            report.add(new String[] {scenario.id(), scenario.kind(), scenario.title(), expected, "–", "MISSING"});
            fail("Scenario " + scenario.id() + " has no new-system side in " + getClass().getSimpleName());
        }
        JsonNode actual;
        try {
            actual = MAPPER.valueToTree(newSystem.run(new Fig(api)));
        } catch (Exception | AssertionError e) {
            report.add(new String[] {scenario.id(), scenario.kind(), scenario.title(), expected,
                    "error: " + String.valueOf(e.getMessage()).lines().findFirst().orElse(""), "ERROR"});
            throw e;
        }
        String shown = COMPACT.writeValueAsString(COMPACT.treeToValue(actual, Object.class));
        if (scenario.kind().equals("bugfix")) {
            compareFix(scenario, expected, actual, shown);
            return;
        }
        List<String> differences = JsonDiff.diff(scenario.moodle(), actual);
        report.add(new String[] {scenario.id(), scenario.kind(), scenario.title(), expected, shown,
                differences.isEmpty() ? "SAME" : "DIFF"});
        if (!differences.isEmpty()) {
            fail(scenario.id() + " (" + scenario.title() + "): the new system differs from Moodle:\n  - "
                    + String.join("\n  - ", differences));
        }
    }

    private void compareFix(RuleScenario scenario, String expected, JsonNode actual, String shown) {
        Object fix = fixes().get(scenario.id());
        if (fix == null) {
            report.add(new String[] {scenario.id(), scenario.kind(), scenario.title(), expected, shown, "MISSING"});
            fail("Bug-fix scenario " + scenario.id() + " has no intended result in fixes()");
        }
        JsonNode intended = MAPPER.valueToTree(fix);
        boolean bugShown = !JsonDiff.diff(scenario.moodle(), intended).isEmpty();
        List<String> differences = JsonDiff.diff(intended, actual);
        report.add(new String[] {scenario.id(), scenario.kind(), scenario.title(), expected, shown,
                !bugShown ? "BUG NOT SHOWN" : differences.isEmpty() ? "FIXED" : "NOT FIXED"});
        if (!bugShown) {
            fail(scenario.id() + ": Moodle already gives the fixed result, so the scenario does not show the bug");
        }
        if (!differences.isEmpty()) {
            fail(scenario.id() + " (" + scenario.title() + "): the new system does not give the fixed result:\n  - "
                    + String.join("\n  - ", differences));
        }
    }

    @AfterAll
    void writeReport() {
        if (report.isEmpty()) {
            return;
        }
        long same = report.stream().filter(r -> r[5].equals("SAME")).count();
        long fixed = report.stream().filter(r -> r[5].equals("FIXED")).count();
        StringBuilder md = new StringBuilder("## ").append(title()).append("\n\n");
        if (report.stream().noneMatch(r -> r[1].equals("bugfix"))) {
            md.append(same).append("/").append(report.size())
                    .append(" scenarios give the same result in Moodle and the new system.\n\n");
        } else {
            md.append(fixed).append("/").append(report.size())
                    .append(" bugs are shown in Moodle and fixed in the new system.\n\n");
        }
        md.append("| Scenario | Kind | What | Moodle | New system | Result |\n|---|---|---|---|---|---|\n");
        report.forEach(row -> md.append("| ").append(String.join(" | ", escape(row))).append(" |\n"));
        System.out.println(md);
        try {
            Path out = Path.of("target", "golden-master", "rules-" + module() + ".md");
            Files.createDirectories(out.getParent());
            Files.writeString(out, md, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String[] escape(String[] row) {
        String[] out = new String[row.length];
        for (int i = 0; i < row.length; i++) {
            out[i] = row[i].replace("|", "\\|");
        }
        return out;
    }
}
