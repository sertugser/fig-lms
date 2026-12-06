package com.figlms.course.internal;

import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseStructure;
import com.figlms.identity.api.Capability;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** {@link CourseStructure} for the other modules: sections, groups and completion tracking of a course. */
@Service
@Transactional
class DefaultCourseStructure implements CourseStructure {

    private final CourseStructureRepository repository;
    private final SectionService sections;
    private final GroupService groups;
    private final AccessControl access;

    DefaultCourseStructure(CourseStructureRepository repository, SectionService sections, GroupService groups,
            AccessControl access) {
        this.repository = repository;
        this.sections = sections;
        this.groups = groups;
        this.access = access;
    }

    @Override
    public boolean sectionExists(long courseId, int section) {
        return section == 0 || sections.ensure(courseId).stream().anyMatch(s -> s.section() == section);
    }

    @Override
    public boolean sectionVisibleTo(String username, long courseId, int section) {
        return section == 0 || repository.section(courseId, section).map(s -> s.visible()).orElse(true)
                || access.has(username, courseId, Capability.VIEW_HIDDEN_SECTIONS);
    }

    @Override
    public void place(long courseId, String activityKey, int section) {
        repository.place(courseId, activityKey, section);
    }

    @Override
    @Transactional(readOnly = true)
    public int sectionOf(String activityKey) {
        return repository.sectionOf(activityKey).orElse(0);
    }

    @Override
    public Optional<Set<Long>> visibleUsers(String caller, long courseId, Long groupId) {
        return groups.visibleUsers(caller, courseId, groupId);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean completionEnabled(long courseId) {
        return repository.options(courseId).map(CourseStructureRepository.OptionsRow::enableCompletion).orElse(true);
    }
}
