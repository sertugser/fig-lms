package com.figlms.migration;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** What the migration did per entity: rows added, rows updated, rows left out and why. */
final class Report {

    static final class Entity {
        int read;
        int inserted;
        int updated;
        int unchanged;
        final Map<String, Integer> skipped = new LinkedHashMap<>();
        final List<String> notes = new ArrayList<>();

        int skippedTotal() {
            return skipped.values().stream().mapToInt(Integer::intValue).sum();
        }
    }

    private final Map<String, Entity> entities = new LinkedHashMap<>();

    Entity of(String entity) {
        return entities.computeIfAbsent(entity, e -> new Entity());
    }

    void read(String entity) {
        of(entity).read++;
    }

    void inserted(String entity) {
        of(entity).inserted++;
    }

    void updated(String entity) {
        of(entity).updated++;
    }

    void unchanged(String entity) {
        of(entity).unchanged++;
    }

    void skipped(String entity, String reason) {
        of(entity).skipped.merge(reason, 1, Integer::sum);
    }

    void note(String entity, String note) {
        if (!of(entity).notes.contains(note)) {
            of(entity).notes.add(note);
        }
    }

    Map<String, Entity> entities() {
        return entities;
    }

    /** Rows added or updated. */
    int changes() {
        return entities.values().stream().mapToInt(e -> e.inserted + e.updated).sum();
    }

    /** Rows the new schema rejected: a failed migration, not a decision of the mapping. */
    int rejected() {
        return entities.values().stream()
                .mapToInt(e -> e.skipped.entrySet().stream().filter(s -> s.getKey().startsWith("rejected:"))
                        .mapToInt(Map.Entry::getValue).sum())
                .sum();
    }

    String table() {
        StringBuilder sb = new StringBuilder();
        sb.append(String.format("%-26s %6s %8s %8s %9s %8s%n", "Entity", "Read", "Added", "Updated", "Unchanged", "Left out"));
        entities.forEach((name, e) -> sb.append(String.format("%-26s %6d %8d %8d %9d %8d%n", name, e.read, e.inserted,
                e.updated, e.unchanged, e.skippedTotal())));
        entities.forEach((name, e) -> {
            e.skipped.forEach((reason, n) -> sb.append("  ").append(name).append(": ").append(n).append(" left out, ")
                    .append(reason).append('\n'));
            e.notes.forEach(note -> sb.append("  ").append(name).append(": ").append(note).append('\n'));
        });
        return sb.toString();
    }
}
