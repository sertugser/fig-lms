package com.figlms.course.internal;

import com.figlms.ApiException;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseSummary;
import com.figlms.course.api.GroupMode;
import com.figlms.course.api.UnknownCourseException;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Groups of a course (REQ-CRS-14), Moodle's {@code groups} and {@code groups_members}. Who may see which group follows
 * the course's group mode: with separate groups, a user without {@code moodle/site:accessallgroups} sees only their
 * own groups.
 */
@Service
@Transactional
class GroupService {

    static final int NAME_MAX = 254;

    record Member(String username, String fullName) {
    }

    record GroupView(long id, String name, String description, List<Member> members) {
    }

    record GroupInput(String name, String description) {
    }

    record MembersInput(List<String> usernames) {
    }

    private final CourseRepository courses;
    private final CourseStructureRepository repository;
    private final AccessControl access;
    private final UserDirectory users;

    GroupService(CourseRepository courses, CourseStructureRepository repository, AccessControl access, UserDirectory users) {
        this.courses = courses;
        this.repository = repository;
        this.access = access;
        this.users = users;
    }

    /** The groups the caller may see, with their members. */
    @Transactional(readOnly = true)
    List<GroupView> list(String caller, String shortname) {
        CourseSummary course = require(shortname);
        access.require(caller, course.id(), Capability.COURSE_VIEW_PARTICIPANTS);
        Set<Long> allowed = seeAll(caller, course.id()) ? null : repository.groupsOf(course.id(), users.require(caller).id());
        return repository.groups(course.id()).stream().filter(g -> allowed == null || allowed.contains(g.id())).map(this::view).toList();
    }

    GroupView create(String caller, String shortname, GroupInput input) {
        CourseSummary course = requireManager(caller, shortname);
        String name = validName(course.id(), input.name(), 0);
        long id = repository.insertGroup(course.id(), name, description(input));
        return view(repository.group(id).orElseThrow());
    }

    GroupView update(String caller, String shortname, long groupId, GroupInput input) {
        CourseSummary course = requireManager(caller, shortname);
        CourseStructureRepository.GroupRow group = requireGroup(course, groupId);
        repository.updateGroup(group.id(), validName(course.id(), input.name(), group.id()), description(input));
        return view(repository.group(group.id()).orElseThrow());
    }

    void delete(String caller, String shortname, long groupId) {
        CourseSummary course = requireManager(caller, shortname);
        repository.deleteGroup(requireGroup(course, groupId).id());
    }

    /** Replaces the members; each must be a participant of the course (any enrolment, also suspended). */
    GroupView setMembers(String caller, String shortname, long groupId, MembersInput input) {
        CourseSummary course = requireManager(caller, shortname);
        CourseStructureRepository.GroupRow group = requireGroup(course, groupId);
        Set<Long> ids = new LinkedHashSet<>();
        for (String username : input.usernames() == null ? List.<String>of() : input.usernames()) {
            UserAccount user = users.require(username);
            if (!access.isEnrolled(user.id(), course.id(), false)) {
                throw ApiException.invalid("NOT_ENROLLED", username + " is not a participant of " + shortname + ".");
            }
            ids.add(user.id());
        }
        repository.replaceMembers(group.id(), ids);
        return view(group);
    }

    /** The rows a caller may see in a course list for the group asked for; empty when there is no limit. */
    @Transactional(readOnly = true)
    Optional<Set<Long>> visibleUsers(String caller, long courseId, Long groupId) {
        boolean all = seeAll(caller, courseId);
        if (groupId != null) {
            CourseStructureRepository.GroupRow group = repository.group(groupId).filter(g -> g.courseId() == courseId)
                    .orElseThrow(() -> ApiException.notFound("UNKNOWN_GROUP", "There is no such group in this course."));
            if (!all && !repository.groupsOf(courseId, users.require(caller).id()).contains(group.id())) {
                throw ApiException.forbidden("GROUP_NOT_ALLOWED", "You can only see your own groups in this course.");
            }
            return Optional.of(repository.members(group.id()));
        }
        if (all) {
            return Optional.empty();
        }
        Set<Long> members = new TreeSet<>();
        repository.groupsOf(courseId, users.require(caller).id()).forEach(g -> members.addAll(repository.members(g)));
        return Optional.of(members);
    }

    /** User id to the names of their groups in the course, for the participants list. */
    @Transactional(readOnly = true)
    Map<Long, List<String>> groupNames(long courseId) {
        Map<Long, List<String>> result = new HashMap<>();
        for (CourseStructureRepository.GroupRow g : repository.groups(courseId)) {
            repository.members(g.id()).forEach(u -> result.computeIfAbsent(u, k -> new ArrayList<>()).add(g.name()));
        }
        return result;
    }

    /** Everyone sees every group without separate groups; with them, only users who may access all groups do. */
    private boolean seeAll(String caller, long courseId) {
        GroupMode mode = repository.options(courseId).orElseThrow().groupMode();
        return mode != GroupMode.SEPARATE || access.has(caller, courseId, Capability.ACCESS_ALL_GROUPS);
    }

    private String validName(long courseId, String raw, long exceptId) {
        String name = raw == null ? "" : raw.strip();
        if (name.isEmpty()) {
            throw ApiException.invalid("GROUP_NAME_REQUIRED", "A group needs a name.");
        }
        if (name.length() > NAME_MAX) {
            throw ApiException.invalid("GROUP_NAME_TOO_LONG", "A group name can have at most " + NAME_MAX + " characters.");
        }
        if (repository.groupNameTaken(courseId, name, exceptId)) {
            throw ApiException.conflict("GROUP_NAME_TAKEN", "A group with this name already exists in this course.");
        }
        return name;
    }

    private static String description(GroupInput input) {
        return input.description() == null ? "" : input.description().strip();
    }

    private GroupView view(CourseStructureRepository.GroupRow g) {
        List<Member> members = repository.members(g.id()).stream().map(users::findById).flatMap(Optional::stream)
                .map(u -> new Member(u.username(), u.fullName())).sorted(Comparator.comparing(Member::username)).toList();
        return new GroupView(g.id(), g.name(), g.description(), members);
    }

    private CourseStructureRepository.GroupRow requireGroup(CourseSummary course, long groupId) {
        return repository.group(groupId).filter(g -> g.courseId() == course.id())
                .orElseThrow(() -> ApiException.notFound("UNKNOWN_GROUP", "There is no such group in this course."));
    }

    private CourseSummary requireManager(String caller, String shortname) {
        CourseSummary course = require(shortname);
        access.require(caller, course.id(), Capability.MANAGE_GROUPS);
        return course;
    }

    private CourseSummary require(String shortname) {
        return courses.courseByShortname(shortname).orElseThrow(() -> new UnknownCourseException(shortname));
    }
}
