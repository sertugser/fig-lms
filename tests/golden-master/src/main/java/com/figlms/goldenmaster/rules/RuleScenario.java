package com.figlms.goldenmaster.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.figlms.goldenmaster.Snapshots;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * One scenario of a preserved rule, as Moodle answered it: {@code id} = {@code REQ-XXX-NN-kind}, {@code kind} = normal,
 * boundary, invalid or unauthorized, and {@code moodle} = the outcome in words both systems can give (never ids or
 * times). The scenarios of a module are in {@code tests/golden-master/moodle/<module>.php}; their saved answers in
 * {@code snapshots/rules/<module>.json}.
 */
public record RuleScenario(String id, String req, String kind, String title, JsonNode moodle) {

    /** The modules with scenario files, in the order of the SRS. */
    public static final List<String> MODULES = List.of("identity", "course", "grading", "advising", "assignment", "files",
            "bugfixes");

    /** {@code snapshots/rules/} (or {@code <golden.snapshots>/rules/}). */
    public static Snapshots snapshots() {
        return new Snapshots(Path.of(System.getProperty("golden.snapshots", "snapshots")).resolve("rules"));
    }

    public static List<RuleScenario> load(String module) {
        Snapshots snapshots = snapshots();
        if (!snapshots.exists(module)) {
            throw new IllegalStateException("No saved Moodle answers for module '" + module + "' at "
                    + snapshots.fileFor(module) + ". Fetch them first: ./mvnw -q compile exec:java "
                    + "-Dexec.mainClass=com.figlms.goldenmaster.rules.FetchRules");
        }
        List<RuleScenario> scenarios = new ArrayList<>();
        for (JsonNode node : snapshots.load(module)) {
            scenarios.add(new RuleScenario(node.path("id").asText(), node.path("req").asText(), node.path("kind").asText(),
                    node.path("title").asText(), node.path("moodle")));
        }
        return scenarios;
    }
}
