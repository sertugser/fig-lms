package com.figlms.course.internal;

import com.figlms.ApiException;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseSummary;
import com.figlms.course.api.GroupMode;
import com.figlms.course.api.UnknownCourseException;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.Role;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The rest of Moodle's course settings form (REQ-CRS-12, REQ-CRS-15): description, format, forced language, number
 * of announcements, activity dates, completion tracking, group mode, role names and tags; and changing a course's
 * names, category and dates after it was created ({@code moodle/course:update}).
 */
@Service
@Transactional
class CourseSettingsService {

    static final int SUMMARY_MAX = 20_000;
    static final int ROLE_NAME_MAX = 255;
    static final int TAG_MAX = 50;
    static final int TAGS_MAX = 20;
    static final Set<String> FORMATS = Set.of("TOPICS", "WEEKS");
    static final Set<String> LANGUAGES = Set.of("en", "tr");

    /** The settings as the course page and the settings form read them. */
    record CourseOptions(String summary, String format, String lang, int newsItems, boolean showActivityDates,
            boolean enableCompletion, GroupMode groupMode, Map<Role, String> roleNames, List<String> tags) {
    }

    /** What a form sends; {@code null} keeps the current value (on a new course: Moodle's default). */
    record OptionsInput(String summary, String format, Integer numSections, String lang, Integer newsItems,
            Boolean showActivityDates, Boolean enableCompletion, GroupMode groupMode, Map<Role, String> roleNames,
            List<String> tags) {
    }

    record CourseEdit(String fullname, String shortname, String idnumber, Long categoryId, Instant startdate,
            Instant enddate, Boolean visible, Boolean showGrades, OptionsInput options) {
    }

    private final CourseRepository courses;
    private final CourseStructureRepository repository;
    private final CategoryService categories;
    private final SectionService sections;
    private final AccessControl access;

    CourseSettingsService(CourseRepository courses, CourseStructureRepository repository, CategoryService categories,
            SectionService sections, AccessControl access) {
        this.courses = courses;
        this.repository = repository;
        this.categories = categories;
        this.sections = sections;
        this.access = access;
    }

    private static final CourseStructureRepository.OptionsRow DEFAULTS =
            new CourseStructureRepository.OptionsRow("", "TOPICS", null, 5, true, true, GroupMode.NONE);

    /** Checks the options of a new course before anything is stored. */
    void check(OptionsInput input) {
        if (input == null) {
            return;
        }
        resolve(DEFAULTS, input);
        if (input.roleNames() != null) {
            roleNames(input.roleNames());
        }
        if (input.tags() != null) {
            tags(input.tags());
        }
        if (input.numSections() != null && (input.numSections() < 0 || input.numSections() > SectionService.MAX_SECTIONS)) {
            throw ApiException.invalid("INVALID_SECTION_COUNT", "The number of sections must be from 0 to " + SectionService.MAX_SECTIONS + ".");
        }
    }

    /** A new course: its options (Moodle's defaults where none are given) and its sections. */
    void applyToNewCourse(long courseId, OptionsInput input) {
        OptionsInput in = input == null ? new OptionsInput(null, null, null, null, null, null, null, null, null, null) : input;
        apply(courseId, in);
        sections.create(courseId, in.numSections() == null ? SectionService.DEFAULT_SECTIONS : in.numSections());
    }

    @Transactional(readOnly = true)
    CourseOptions options(long courseId) {
        CourseStructureRepository.OptionsRow o = repository.options(courseId).orElseThrow();
        return new CourseOptions(o.summary(), o.format(), o.lang(), o.newsItems(), o.showActivityDates(), o.enableCompletion(),
                o.groupMode(), repository.roleNames(courseId), repository.tags(courseId));
    }

    /** Moodle's "Edit course settings": names, category, dates, visibility, grades shown and every option. */
    CourseSummary edit(String caller, String shortname, CourseEdit in) {
        CourseSummary course = courses.courseByShortname(shortname).orElseThrow(() -> new UnknownCourseException(shortname));
        access.require(caller, course.id(), Capability.COURSE_UPDATE);
        String fullname = in.fullname() == null ? course.fullname() : in.fullname().strip();
        String newShortname = in.shortname() == null ? course.shortname() : in.shortname().strip();
        String idnumber = in.idnumber() == null ? course.idnumber() : CategoryService.emptyToNull(in.idnumber());
        CourseService.validateNames(fullname, newShortname, idnumber);
        long categoryId = in.categoryId() == null ? course.categoryId() : categories.requireCategory(in.categoryId()).id();
        Instant start = in.startdate() == null ? course.startdate() : in.startdate();
        Instant end = in.startdate() == null && in.enddate() == null ? course.enddate() : in.enddate();
        CourseService.validateDates(start, end);
        if (repository.shortnameTakenByOther(newShortname, course.id())) {
            throw ApiException.conflict("SHORTNAME_TAKEN", "Short name is already used for another course (" + newShortname + ")");
        }
        if (idnumber != null && repository.idnumberTakenByOther(idnumber, course.id())) {
            throw ApiException.conflict("COURSE_IDNUMBER_TAKEN", "ID number is already used for another course (" + idnumber + ")");
        }
        repository.updateCourse(course.id(), categoryId, fullname, newShortname, idnumber, start, end,
                in.visible() == null ? course.visible() : in.visible(),
                in.showGrades() == null ? course.showGrades() : in.showGrades());
        if (in.options() != null) {
            apply(course.id(), in.options());
        }
        return courses.course(course.id()).orElseThrow();
    }

    /** The name the course gives a role, or {@code null} for the standard name. */
    @Transactional(readOnly = true)
    String roleName(long courseId, Role role) {
        return repository.roleNames(courseId).get(role);
    }

    private void apply(long courseId, OptionsInput in) {
        repository.setOptions(courseId, resolve(repository.options(courseId).orElseThrow(), in));
        if (in.roleNames() != null) {
            repository.replaceRoleNames(courseId, roleNames(in.roleNames()));
        }
        if (in.tags() != null) {
            repository.replaceTags(courseId, tags(in.tags()));
        }
    }

    /** The options after the change, checked; {@code null} fields keep the old value. */
    private static CourseStructureRepository.OptionsRow resolve(CourseStructureRepository.OptionsRow old, OptionsInput in) {
        String summary = in.summary() == null ? old.summary() : in.summary().strip();
        if (summary.length() > SUMMARY_MAX) {
            throw ApiException.invalid("SUMMARY_TOO_LONG", "The course summary can have at most " + SUMMARY_MAX + " characters.");
        }
        String format = in.format() == null ? old.format() : in.format().toUpperCase(Locale.ROOT);
        if (!FORMATS.contains(format)) {
            throw ApiException.invalid("INVALID_FORMAT", "The course format must be TOPICS or WEEKS.");
        }
        String lang = in.lang() == null ? old.lang() : CategoryService.emptyToNull(in.lang());
        if (lang != null && !LANGUAGES.contains(lang)) {
            throw ApiException.invalid("INVALID_LANGUAGE", "The forced language must be en or tr, or none.");
        }
        int newsItems = in.newsItems() == null ? old.newsItems() : in.newsItems();
        if (newsItems < 0 || newsItems > 10) {
            throw ApiException.invalid("INVALID_NEWS_ITEMS", "The number of announcements must be from 0 to 10.");
        }
        return new CourseStructureRepository.OptionsRow(summary, format, lang, newsItems,
                in.showActivityDates() == null ? old.showActivityDates() : in.showActivityDates(),
                in.enableCompletion() == null ? old.enableCompletion() : in.enableCompletion(),
                in.groupMode() == null ? old.groupMode() : in.groupMode());
    }

    /** Blank names are dropped (the role keeps its standard name). */
    private static Map<Role, String> roleNames(Map<Role, String> input) {
        Map<Role, String> names = new EnumMap<>(Role.class);
        input.forEach((role, raw) -> {
            String name = raw == null ? "" : raw.strip();
            if (name.length() > ROLE_NAME_MAX) {
                throw ApiException.invalid("ROLE_NAME_TOO_LONG", "A role name can have at most " + ROLE_NAME_MAX + " characters.");
            }
            if (!name.isEmpty()) {
                names.put(role, name);
            }
        });
        return names;
    }

    /** Trimmed, blank ones dropped, each once (Moodle compares tags without case). */
    private static Set<String> tags(List<String> input) {
        Set<String> seen = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        for (String raw : input) {
            String tag = raw == null ? "" : raw.strip();
            if (tag.length() > TAG_MAX) {
                throw ApiException.invalid("TAG_TOO_LONG", "A tag can have at most " + TAG_MAX + " characters.");
            }
            if (!tag.isEmpty()) {
                seen.add(tag);
            }
        }
        if (seen.size() > TAGS_MAX) {
            throw ApiException.invalid("TOO_MANY_TAGS", "A course can have at most " + TAGS_MAX + " tags.");
        }
        return seen;
    }
}
