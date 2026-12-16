package com.figlms.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.figlms.identity.api.Capability;
import com.figlms.identity.api.Role;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/**
 * The default grants of every capability are Moodle 5.3.1's ({@code get_default_capabilities()} of the archetypes
 * student, teacher, editingteacher, manager, read from the Docker Moodle on 2026-11-28).
 */
class CapabilityDefaultsTest {

    private static final Set<Role> STAFF = EnumSet.of(Role.TEACHER, Role.EDITING_TEACHER, Role.MANAGER);
    private static final Set<Role> EDITORS = EnumSet.of(Role.EDITING_TEACHER, Role.MANAGER);

    private static final Map<String, Set<Role>> MOODLE = Map.ofEntries(
            Map.entry("moodle/course:create", EnumSet.of(Role.MANAGER)),
            Map.entry("moodle/category:manage", EnumSet.of(Role.MANAGER)),
            Map.entry("moodle/course:update", EDITORS),
            Map.entry("moodle/course:viewhiddencourses", STAFF),
            Map.entry("moodle/course:viewhiddensections", EDITORS),
            Map.entry("moodle/course:managegroups", EDITORS),
            Map.entry("moodle/site:accessallgroups", EDITORS),
            Map.entry("moodle/course:viewparticipants", EnumSet.allOf(Role.class)),
            Map.entry("enrol/manual:enrol", EDITORS),
            Map.entry("enrol/self:config", EDITORS),
            Map.entry("enrol/self:enrolself", EnumSet.noneOf(Role.class)),
            Map.entry("moodle/role:assign", EDITORS),
            Map.entry("moodle/course:manageactivities", EDITORS),
            Map.entry("moodle/course:ignoreavailabilityrestrictions", STAFF),
            Map.entry("report/completion:view", STAFF),
            Map.entry("moodle/course:markcomplete", STAFF),
            Map.entry("mod/forum:addnews", STAFF),
            Map.entry("moodle/course:viewhiddenactivities", STAFF),
            Map.entry("mod/forum:startdiscussion", EnumSet.allOf(Role.class)),
            Map.entry("mod/forum:replypost", EnumSet.allOf(Role.class)),
            Map.entry("mod/forum:deleteanypost", STAFF),
            Map.entry("mod/quiz:attempt", EnumSet.of(Role.STUDENT)),
            Map.entry("mod/quiz:viewreports", STAFF),
            Map.entry("moodle/calendar:manageentries", STAFF),
            Map.entry("moodle/calendar:manageownentries", EnumSet.noneOf(Role.class)),
            Map.entry("mod/assign:view", EnumSet.allOf(Role.class)),
            Map.entry("mod/assign:submit", EnumSet.of(Role.STUDENT)),
            Map.entry("mod/assign:grade", STAFF),
            Map.entry("moodle/grade:view", EnumSet.of(Role.STUDENT)),
            Map.entry("moodle/grade:viewall", STAFF),
            Map.entry("moodle/grade:viewhidden", STAFF),
            Map.entry("moodle/grade:edit", EDITORS),
            Map.entry("moodle/grade:manage", EDITORS));

    @Test
    void normal_everyCapabilityHasMoodlesDefaultRoles() {
        for (Capability capability : Capability.values()) {
            Set<Role> granted = EnumSet.allOf(Role.class).stream().filter(capability::grantedTo)
                    .collect(Collectors.toCollection(() -> EnumSet.noneOf(Role.class)));
            assertThat(granted).as(capability.moodleName()).isEqualTo(MOODLE.get(capability.moodleName()));
        }
    }

    @Test
    void boundary_nonEditingTeacherGradesInTheActivityButNotInTheGradebook() {
        assertThat(Capability.ASSIGN_GRADE.grantedTo(Role.TEACHER)).isTrue();
        assertThat(Capability.GRADE_EDIT.grantedTo(Role.TEACHER)).isFalse();
    }
}
