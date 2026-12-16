package com.figlms.planning.internal;

import com.figlms.ApiException;
import com.figlms.advising.api.AdvisorDirectory;
import com.figlms.advising.api.CreditPolicy;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseSummary;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * REQ-PLN-16: the site administrator and advisors keep the curriculum the planner works on: its courses, their
 * credits, the terms they are taught in, their difficulty and their prerequisites. Every logged-in user may read it.
 */
@Service
@Transactional
class CurriculumEditor {

    static final Pattern CODE = Pattern.compile("[A-Z][A-Z0-9]{1,19}");
    static final Set<String> OFFERED = Set.of("FALL", "SPRING", "BOTH");

    /**
     * @param linked the course exists in the course module, so its completion comes from there
     * @param requiredBy curriculum courses that need this one
     */
    record CourseView(String code, String title, int credits, String offered, int difficulty, List<String> prerequisites,
            boolean linked, List<String> requiredBy) {
    }

    record CurriculumView(boolean canEdit, int creditLimit, int totalCredits, List<CourseView> courses) {
    }

    /** The fields of a course; {@code code} only when creating. */
    record CourseRequest(String code, String title, Integer credits, String offered, Integer difficulty,
            List<String> prerequisites) {
    }

    private final PlanningRepository repository;
    private final UserDirectory users;
    private final AdvisorDirectory advisors;
    private final CreditPolicy credits;
    private final CourseCatalog catalog;

    CurriculumEditor(PlanningRepository repository, UserDirectory users, AdvisorDirectory advisors, CreditPolicy credits,
            CourseCatalog catalog) {
        this.repository = repository;
        this.users = users;
        this.advisors = advisors;
        this.credits = credits;
        this.catalog = catalog;
    }

    @Transactional(readOnly = true)
    CurriculumView curriculum(String caller) {
        UserAccount user = users.require(caller);
        List<CurriculumCourse> courses = repository.curriculum();
        Map<String, List<String>> requiredBy = new HashMap<>();
        for (CurriculumCourse c : courses) {
            for (String p : c.prerequisites()) {
                requiredBy.computeIfAbsent(p, k -> new ArrayList<>()).add(c.code());
            }
        }
        List<CourseView> views = courses.stream().map(c -> new CourseView(c.code(), c.title(), c.credits(), c.offered(),
                c.difficulty(), List.copyOf(new TreeSet<>(c.prerequisites())), c.courseId() != null,
                List.copyOf(new TreeSet<>(requiredBy.getOrDefault(c.code(), List.of()))))).toList();
        return new CurriculumView(mayEdit(user), credits.termCreditLimit(),
                courses.stream().mapToInt(CurriculumCourse::credits).sum(), views);
    }

    CurriculumView create(String caller, CourseRequest request) {
        requireMayEdit(caller);
        String code = request.code() == null ? "" : request.code().trim().toUpperCase();
        if (!CODE.matcher(code).matches()) {
            throw ApiException.invalid("INVALID_CODE", "A code is 2 to 20 capital letters and digits and starts with a letter, like CS330.");
        }
        List<CurriculumCourse> curriculum = repository.curriculum();
        if (curriculum.stream().anyMatch(c -> c.code().equals(code))) {
            throw ApiException.conflict("CODE_TAKEN", code + " is already in the curriculum.");
        }
        // A course of the course module with this short name is linked, so its completion counts (REQ-ADV-05).
        Long courseId = catalog.findByShortname(code).map(CourseSummary::id).orElse(null);
        CurriculumCourse course = validated(code, request, courseId, curriculum);
        repository.insertCourse(course);
        return curriculum(caller);
    }

    CurriculumView update(String caller, String code, CourseRequest request) {
        requireMayEdit(caller);
        List<CurriculumCourse> curriculum = repository.curriculum();
        CurriculumCourse old = curriculum.stream().filter(c -> c.code().equals(code)).findFirst()
                .orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "No curriculum course " + code + "."));
        repository.updateCourse(validated(code, request, old.courseId(), curriculum));
        return curriculum(caller);
    }

    CurriculumView delete(String caller, String code) {
        requireMayEdit(caller);
        List<CurriculumCourse> curriculum = repository.curriculum();
        CurriculumCourse course = curriculum.stream().filter(c -> c.code().equals(code)).findFirst()
                .orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "No curriculum course " + code + "."));
        List<String> needers = curriculum.stream().filter(c -> c.prerequisites().contains(code)).map(CurriculumCourse::code)
                .sorted().toList();
        if (!needers.isEmpty()) {
            throw ApiException.conflict("COURSE_IS_PREREQUISITE",
                    code + " is a prerequisite of " + String.join(", ", needers) + "; remove it there first.");
        }
        if (course.courseId() != null) {
            throw ApiException.conflict("COURSE_LINKED",
                    code + " is a course of the course module; students' completion depends on it.");
        }
        repository.deleteCourse(code);
        return curriculum(caller);
    }

    private CurriculumCourse validated(String code, CourseRequest r, Long courseId, List<CurriculumCourse> curriculum) {
        String title = validTitle(r);
        validateRules(r);
        Set<String> prerequisites = validPrerequisites(code, r, curriculum);
        return new CurriculumCourse(code, title, r.credits(), r.offered(), r.difficulty(), courseId, prerequisites);
    }

    private static String validTitle(CourseRequest r) {
        String title = r.title() == null ? "" : r.title().trim();
        if (title.isEmpty() || title.length() > 255) {
            throw ApiException.invalid("INVALID_TITLE", "A title is 1 to 255 characters.");
        }
        return title;
    }

    /** Credits, terms taught and difficulty. */
    private void validateRules(CourseRequest r) {
        int limit = credits.termCreditLimit();
        if (r.credits() == null || r.credits() < 1 || r.credits() > limit) {
            // A course above the term credit limit could never be planned (REQ-PLN-03).
            throw ApiException.invalid("INVALID_CURRICULUM_CREDITS", "Credits are from 1 to the term credit limit (" + limit + ").");
        }
        if (r.offered() == null || !OFFERED.contains(r.offered())) {
            throw ApiException.invalid("INVALID_OFFERED", "offered is FALL, SPRING or BOTH.");
        }
        if (r.difficulty() == null || r.difficulty() < 1 || r.difficulty() > 3) {
            throw ApiException.invalid("INVALID_DIFFICULTY", "difficulty is 1 (light), 2 (normal) or 3 (hard).");
        }
    }

    /** Other curriculum courses, and no cycle through them. */
    private static Set<String> validPrerequisites(String code, CourseRequest r, List<CurriculumCourse> curriculum) {
        Set<String> prerequisites = new TreeSet<>(r.prerequisites() == null ? List.of() : r.prerequisites());
        Map<String, Set<String>> graph = new HashMap<>();
        curriculum.forEach(c -> graph.put(c.code(), c.prerequisites()));
        for (String p : prerequisites) {
            if (p.equals(code)) {
                throw ApiException.invalid("INVALID_PREREQUISITE", code + " cannot need itself.");
            }
            if (!graph.containsKey(p)) {
                throw ApiException.invalid("INVALID_PREREQUISITE", "No curriculum course " + p + ".");
            }
        }
        graph.put(code, prerequisites);
        if (reaches(graph, prerequisites, code, new HashSet<>())) {
            throw ApiException.invalid("PREREQUISITE_CYCLE",
                    "These prerequisites would make a cycle: a course would need itself through others.");
        }
        return prerequisites;
    }

    /** Does following prerequisites from {@code from} lead back to {@code target}? */
    private static boolean reaches(Map<String, Set<String>> graph, Set<String> from, String target, Set<String> seen) {
        for (String next : from) {
            if (next.equals(target)) {
                return true;
            }
            if (seen.add(next) && reaches(graph, graph.getOrDefault(next, Set.of()), target, seen)) {
                return true;
            }
        }
        return false;
    }

    private boolean mayEdit(UserAccount user) {
        return user.siteAdmin() || advisors.isAdvisor(user.id());
    }

    private void requireMayEdit(String caller) {
        if (!mayEdit(users.require(caller))) {
            throw ApiException.forbidden("FORBIDDEN", "Only the site administrator and advisors may change the curriculum.");
        }
    }
}
