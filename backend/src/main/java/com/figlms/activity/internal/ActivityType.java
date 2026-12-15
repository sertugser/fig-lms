package com.figlms.activity.internal;

import java.util.Locale;
import java.util.Set;

/**
 * The activity and resource types of the chooser (Moodle module names in brackets). Assignments live in their own
 * module. Each type allows some completion rules (Moodle's activity completion settings).
 */
enum ActivityType {
    /** Moodle {@code quiz}. */
    QUIZ(Set.of("NONE", "SUBMIT", "PASS")),
    /** Moodle {@code forum}. */
    FORUM(Set.of("NONE", "POST")),
    /** Moodle {@code page}. */
    PAGE(Set.of("NONE", "VIEW")),
    /** Moodle {@code resource}: one or more files. */
    RESOURCE(Set.of("NONE", "VIEW")),
    /** Moodle {@code url}. */
    URL(Set.of("NONE", "VIEW"));

    private final Set<String> completions;

    ActivityType(Set<String> completions) {
        this.completions = completions;
    }

    boolean allows(String completion) {
        return completions.contains(completion);
    }

    /** The key other modules use for the activity, for example {@code quiz:12} (as {@code assignment:12}). */
    String key(long id) {
        return name().toLowerCase(Locale.ROOT) + ":" + id;
    }
}
