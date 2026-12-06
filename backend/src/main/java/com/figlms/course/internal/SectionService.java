package com.figlms.course.internal;

import com.figlms.ApiException;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseSummary;
import com.figlms.course.api.UnknownCourseException;
import com.figlms.identity.api.Capability;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Course sections (REQ-CRS-13), Moodle's {@code course_sections}: section 0 is "General", the others are topics or
 * weeks. A hidden section and what is in it are seen only with {@code moodle/course:viewhiddensections} (Moodle's
 * default: hidden sections are completely invisible).
 */
@Service
@Transactional
class SectionService {

    /** Moodle's {@code moodlecourse/maxsections}. */
    static final int MAX_SECTIONS = 52;
    /** Moodle's {@code moodlecourse/numsections}. */
    static final int DEFAULT_SECTIONS = 4;
    static final int NAME_MAX = 255;

    /**
     * @param name      the section's own name, or {@code null} for the format's name (General, Section n, or the week)
     * @param weekStart for the weekly format: the first day of the week; the week ends 6 days later
     */
    record SectionView(int section, String name, Instant weekStart, Instant weekEnd, String summary, boolean visible) {
    }

    record SectionChange(String name, String summary, Boolean visible) {
    }

    private final CourseRepository courses;
    private final CourseStructureRepository repository;
    private final AccessControl access;

    SectionService(CourseRepository courses, CourseStructureRepository repository, AccessControl access) {
        this.courses = courses;
        this.repository = repository;
        this.access = access;
    }

    /** Sections 0..count of a new course. */
    void create(long courseId, int count) {
        if (count < 0 || count > MAX_SECTIONS) {
            throw ApiException.invalid("INVALID_SECTION_COUNT", "The number of sections must be from 0 to " + MAX_SECTIONS + ".");
        }
        for (int n = 0; n <= count; n++) {
            repository.insertSection(courseId, n);
        }
    }

    /** A course made without sections (for example by the data migration) gets Moodle's default ones on first use. */
    List<CourseStructureRepository.SectionRow> ensure(long courseId) {
        List<CourseStructureRepository.SectionRow> rows = repository.sections(courseId);
        if (rows.isEmpty()) {
            create(courseId, DEFAULT_SECTIONS);
            rows = repository.sections(courseId);
        }
        return rows;
    }

    @Transactional(readOnly = true)
    List<SectionView> list(String caller, String shortname) {
        CourseSummary course = require(shortname);
        access.requireCourseAccess(caller, course.id());
        boolean seeHidden = access.has(caller, course.id(), Capability.VIEW_HIDDEN_SECTIONS);
        String format = repository.options(course.id()).orElseThrow().format();
        return ensure(course.id()).stream().filter(s -> s.visible() || seeHidden).map(s -> view(s, course, format)).toList();
    }

    SectionView add(String caller, String shortname) {
        CourseSummary course = requireEditable(caller, shortname);
        List<CourseStructureRepository.SectionRow> rows = ensure(course.id());
        int next = rows.get(rows.size() - 1).section() + 1;
        if (next > MAX_SECTIONS) {
            throw ApiException.invalid("MAX_SECTIONS_REACHED", "A course can have at most " + MAX_SECTIONS + " sections.");
        }
        repository.insertSection(course.id(), next);
        return view(repository.section(course.id(), next).orElseThrow(), course, format(course));
    }

    SectionView update(String caller, String shortname, int section, SectionChange change) {
        CourseSummary course = requireEditable(caller, shortname);
        ensure(course.id());
        CourseStructureRepository.SectionRow row = requireSection(course.id(), section);
        String name = change.name() == null ? row.name() : CategoryService.emptyToNull(change.name());
        if (name != null && name.length() > NAME_MAX) {
            throw ApiException.invalid("SECTION_NAME_TOO_LONG", "A section name can have at most " + NAME_MAX + " characters.");
        }
        boolean visible = change.visible() == null ? row.visible() : change.visible();
        if (section == 0 && !visible) {
            throw ApiException.invalid("CANNOT_HIDE_GENERAL", "The General section cannot be hidden.");
        }
        String summary = change.summary() == null ? row.summary() : change.summary().strip();
        repository.updateSection(row.id(), name, summary, visible);
        return view(requireSection(course.id(), section), course, format(course));
    }

    /** Only the last section can be deleted, and only when nothing is in it (no renumbering of activities). */
    void delete(String caller, String shortname, int section) {
        CourseSummary course = requireEditable(caller, shortname);
        List<CourseStructureRepository.SectionRow> rows = ensure(course.id());
        CourseStructureRepository.SectionRow row = requireSection(course.id(), section);
        if (section == 0) {
            throw ApiException.invalid("CANNOT_DELETE_GENERAL", "The General section cannot be deleted.");
        }
        if (section != rows.get(rows.size() - 1).section()) {
            throw ApiException.invalid("ONLY_LAST_SECTION", "Only the last section can be deleted.");
        }
        if (repository.itemsIn(course.id(), section) > 0) {
            throw ApiException.conflict("SECTION_NOT_EMPTY", "Move the activities of this section first.");
        }
        repository.deleteSection(row.id());
    }

    private SectionView view(CourseStructureRepository.SectionRow s, CourseSummary course, String format) {
        Instant weekStart = null;
        Instant weekEnd = null;
        if ("WEEKS".equals(format) && s.section() > 0) {
            weekStart = course.startdate().plus(Duration.ofDays(7L * (s.section() - 1)));
            weekEnd = weekStart.plus(Duration.ofDays(6));
        }
        return new SectionView(s.section(), s.name(), weekStart, weekEnd, s.summary(), s.visible());
    }

    private String format(CourseSummary course) {
        return repository.options(course.id()).orElseThrow().format();
    }

    private CourseStructureRepository.SectionRow requireSection(long courseId, int section) {
        return repository.section(courseId, section)
                .orElseThrow(() -> ApiException.notFound("UNKNOWN_SECTION", "There is no section " + section + " in this course."));
    }

    private CourseSummary requireEditable(String caller, String shortname) {
        CourseSummary course = require(shortname);
        access.require(caller, course.id(), Capability.COURSE_UPDATE);
        return course;
    }

    private CourseSummary require(String shortname) {
        return courses.courseByShortname(shortname).orElseThrow(() -> new UnknownCourseException(shortname));
    }
}
