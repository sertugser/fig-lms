package com.figlms.course.api;

import java.util.Optional;
import java.util.Set;

/**
 * What other modules need of a course's structure: its sections (REQ-CRS-13), its groups (REQ-CRS-14) and whether
 * completion tracking is on (REQ-CRS-12). Activities live in the module that owns them; which section an activity is
 * in is the course's (Moodle {@code course_modules.section}).
 */
public interface CourseStructure {

    /** Does section {@code section} exist in the course? Section 0 always does. */
    boolean sectionExists(long courseId, int section);

    /** May the user see the section? Hidden sections are for users with {@code moodle/course:viewhiddensections}. */
    boolean sectionVisibleTo(String username, long courseId, int section);

    /** Puts an activity into a section of its course. */
    void place(long courseId, String activityKey, int section);

    /** The section of an activity; 0 when it was never placed. */
    int sectionOf(String activityKey);

    /**
     * The users whose rows the caller may see in a course list (grading table, grader report), for the group asked
     * for. Empty: no limit. With separate groups, a caller without {@code moodle/site:accessallgroups} sees only the
     * members of their own groups.
     *
     * @param groupId a group of the course, or {@code null} for every group the caller may see
     * @throws com.figlms.ApiException 403 {@code GROUP_NOT_ALLOWED} for a group the caller may not see, 404 for a
     *                                  group of another course
     */
    Optional<Set<Long>> visibleUsers(String caller, long courseId, Long groupId);

    /** Is completion tracking on in the course (Moodle {@code enablecompletion})? */
    boolean completionEnabled(long courseId);
}
