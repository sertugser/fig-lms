package com.figlms.identity.api;

import static com.figlms.identity.api.Role.EDITING_TEACHER;
import static com.figlms.identity.api.Role.MANAGER;
import static com.figlms.identity.api.Role.STUDENT;
import static com.figlms.identity.api.Role.TEACHER;

import java.util.EnumSet;
import java.util.Set;

/**
 * What a role may do in a course (REQ-IDN-04). The default grants are copied from Moodle 5.3.1
 * ({@code lib/db/access.php}, {@code mod/assign/db/access.php}, {@code enrol/manual/db/access.php},
 * {@code grade/report/user/db/access.php}). Each constant names the Moodle capability it stands for.
 *
 * <p>The site administrator has every capability everywhere. Capabilities that Moodle gives to every logged-in user
 * (the {@code user} archetype) are marked {@link #authenticatedUser()}.
 */
public enum Capability {
    /** {@code moodle/course:create}, checked in the category. Only managers (and site admins) by default. */
    COURSE_CREATE("moodle/course:create", EnumSet.of(MANAGER)),
    /** {@code moodle/category:manage}. */
    CATEGORY_MANAGE("moodle/category:manage", EnumSet.of(MANAGER)),
    /** {@code moodle/course:update}: change course settings, such as the enrolment methods. */
    COURSE_UPDATE("moodle/course:update", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code moodle/course:viewhiddencourses}. */
    COURSE_VIEW_HIDDEN("moodle/course:viewhiddencourses", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code moodle/course:viewhiddensections}: see hidden course sections and what is in them (REQ-CRS-13). */
    VIEW_HIDDEN_SECTIONS("moodle/course:viewhiddensections", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code moodle/course:managegroups}: create groups and choose their members (REQ-CRS-14). */
    MANAGE_GROUPS("moodle/course:managegroups", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code moodle/site:accessallgroups}: see every group, also in separate groups mode (REQ-CRS-14). */
    ACCESS_ALL_GROUPS("moodle/site:accessallgroups", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code moodle/course:viewparticipants}. */
    COURSE_VIEW_PARTICIPANTS("moodle/course:viewparticipants", EnumSet.of(STUDENT, TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code enrol/manual:enrol} (REQ-IDN-05). */
    ENROL_MANUAL("enrol/manual:enrol", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code enrol/self:config}: set up self enrolment in a course. */
    ENROL_SELF_CONFIG("enrol/self:config", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code enrol/self:enrolself}: given to every logged-in user (archetype {@code user}). */
    ENROL_SELF("enrol/self:enrolself", EnumSet.noneOf(Role.class), true),
    /** {@code moodle/role:assign}: assign course roles to others, limited by {@link Role#assignableRoles()}. */
    ROLE_ASSIGN("moodle/role:assign", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code moodle/course:manageactivities}: create and change activities such as assignments. */
    MANAGE_ACTIVITIES("moodle/course:manageactivities", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code moodle/course:ignoreavailabilityrestrictions} (REQ-ADV-07). */
    IGNORE_AVAILABILITY("moodle/course:ignoreavailabilityrestrictions", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code report/completion:view}: see other users' completion and prerequisite status (REQ-ADV-09). */
    COMPLETION_VIEW_REPORT("report/completion:view", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code moodle/course:markcomplete}: mark a student complete (course completion criterion "role"). */
    MARK_COMPLETE("moodle/course:markcomplete", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code mod/forum:addnews}: post a course announcement (REQ-CRS-11; Moodle's "Announcements" forum). */
    FORUM_ADD_NEWS("mod/forum:addnews", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code moodle/course:viewhiddenactivities}: see activities that are hidden from students (REQ-ACT-01). */
    VIEW_HIDDEN_ACTIVITIES("moodle/course:viewhiddenactivities", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code mod/forum:startdiscussion} (REQ-ACT-03). */
    FORUM_START_DISCUSSION("mod/forum:startdiscussion", EnumSet.of(STUDENT, TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code mod/forum:replypost} (REQ-ACT-03). */
    FORUM_REPLY("mod/forum:replypost", EnumSet.of(STUDENT, TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code mod/forum:deleteanypost}: delete other users' posts (REQ-ACT-03). */
    FORUM_DELETE_ANY("mod/forum:deleteanypost", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code mod/quiz:attempt} (REQ-ACT-02). */
    QUIZ_ATTEMPT("mod/quiz:attempt", EnumSet.of(STUDENT)),
    /** {@code mod/quiz:viewreports}: see every student's attempts and grades (REQ-ACT-02). */
    QUIZ_VIEW_REPORTS("mod/quiz:viewreports", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code moodle/calendar:manageentries}: add, change and delete the course's calendar events (REQ-CAL-02). */
    CALENDAR_MANAGE_ENTRIES("moodle/calendar:manageentries", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code moodle/calendar:manageownentries}: every logged-in user keeps their own user events (REQ-CAL-01). */
    CALENDAR_MANAGE_OWN("moodle/calendar:manageownentries", EnumSet.noneOf(Role.class), true),
    /** {@code mod/assign:view}. */
    ASSIGN_VIEW("mod/assign:view", EnumSet.of(STUDENT, TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code mod/assign:submit}. */
    ASSIGN_SUBMIT("mod/assign:submit", EnumSet.of(STUDENT)),
    /** {@code mod/assign:grade}: grade, grant attempts, revert to draft, extensions. */
    ASSIGN_GRADE("mod/assign:grade", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code moodle/grade:view} together with {@code gradereport/user:view}: see one's own grades (REQ-GRD-06). */
    GRADE_VIEW_OWN("moodle/grade:view", EnumSet.of(STUDENT)),
    /** {@code moodle/grade:viewall} (REQ-GRD-08). */
    GRADE_VIEW_ALL("moodle/grade:viewall", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /** {@code moodle/grade:viewhidden} (REQ-GRD-07). */
    GRADE_VIEW_HIDDEN("moodle/grade:viewhidden", EnumSet.of(TEACHER, EDITING_TEACHER, MANAGER)),
    /**
     * {@code moodle/grade:edit} (REQ-GRD-08): editing teacher and manager only. A non-editing teacher grades in the
     * activity ({@code mod/assign:grade}), not in the gradebook (found by the golden master, REQ-GRD-08-normal).
     */
    GRADE_EDIT("moodle/grade:edit", EnumSet.of(EDITING_TEACHER, MANAGER)),
    /** {@code moodle/grade:manage}: change grade items, categories and aggregation settings. */
    GRADE_MANAGE("moodle/grade:manage", EnumSet.of(EDITING_TEACHER, MANAGER));

    private final String moodleName;
    private final Set<Role> roles;
    private final boolean authenticatedUser;

    Capability(String moodleName, Set<Role> roles) {
        this(moodleName, roles, false);
    }

    Capability(String moodleName, Set<Role> roles, boolean authenticatedUser) {
        this.moodleName = moodleName;
        this.roles = roles;
        this.authenticatedUser = authenticatedUser;
    }

    public String moodleName() {
        return moodleName;
    }

    /** {@code true} if a holder of {@code role} has this capability by default. */
    public boolean grantedTo(Role role) {
        return roles.contains(role);
    }

    /** {@code true} if every logged-in user has this capability, whatever their roles (Moodle archetype {@code user}). */
    public boolean authenticatedUser() {
        return authenticatedUser;
    }
}
