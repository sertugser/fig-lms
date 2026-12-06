package com.figlms.planning.internal;

import ai.timefold.solver.core.api.score.buildin.hardmediumsoft.HardMediumSoftScore;
import ai.timefold.solver.core.api.solver.Solver;
import ai.timefold.solver.core.api.solver.SolverFactory;
import ai.timefold.solver.core.config.solver.EnvironmentMode;
import ai.timefold.solver.core.config.solver.SolverConfig;
import ai.timefold.solver.core.config.solver.termination.TerminationConfig;
import com.figlms.ApiException;
import com.figlms.advising.api.AdvisorDirectory;
import com.figlms.advising.api.CompletionService;
import com.figlms.advising.api.CreditPolicy;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The study planner (REQ-PLN-01..10): a term-by-term plan of the curriculum courses a student still has to take.
 * The completion state comes from the advising module, the credit limit from the same rule enrolment uses
 * (REQ-ADV-11), and the plan itself from Timefold Solver (ADR-0003).
 */
@Service
@Transactional
class StudyPlanner {

    static final int DEFAULT_TERMS = 4;
    static final int MAX_TERMS = 8;
    /** REQ-PLN-09: the solver evaluates at most this many moves. */
    static final long MOVE_LIMIT = 20_000L;

    record CourseView(String code, String title, int credits, int difficulty) {
    }

    record TermView(String term, int credits, List<CourseView> courses) {
    }

    /** A course left out of the plan, with the reason (REQ-PLN-05). */
    record UnplannedView(String code, String title, int credits, String reason, String message) {
    }

    record PlanView(String student, String firstTerm, int creditLimit, Integer preferredMaxCredits, boolean valid,
            String score, List<String> completed, List<TermView> terms, List<UnplannedView> unplanned,
            List<String> warnings) {
    }

    record Preferences(Integer maxCreditsPerTerm) {
    }

    private final PlanningRepository repository;
    private final UserDirectory users;
    private final CompletionService completion;
    private final CreditPolicy credits;
    private final AdvisorDirectory advisors;
    private final Clock clock;
    private final SolverFactory<StudyPlan> solverFactory;

    StudyPlanner(PlanningRepository repository, UserDirectory users, CompletionService completion, CreditPolicy credits,
            AdvisorDirectory advisors, Clock clock) {
        this.repository = repository;
        this.users = users;
        this.completion = completion;
        this.credits = credits;
        this.advisors = advisors;
        this.clock = clock;
        // REQ-PLN-09: REPRODUCIBLE and count-based stops make the same input give the same plan. The move count limit
        // is checked for every move, so it also ends a search that no longer completes steps; the time limit is only
        // a safety net and is far above what the sample curriculum needs.
        this.solverFactory = SolverFactory.create(new SolverConfig()
                .withSolutionClass(StudyPlan.class)
                .withEntityClasses(PlannedCourse.class)
                .withConstraintProviderClass(StudyPlanConstraints.class)
                .withEnvironmentMode(EnvironmentMode.REPRODUCIBLE)
                .withRandomSeed(0L)
                .withTerminationConfig(new TerminationConfig()
                        .withUnimprovedStepCountLimit(400)
                        .withMoveCountLimit(MOVE_LIMIT)
                        .withSecondsSpentLimit(10L)));
    }

    // ---- REQ-PLN-01: the plan

    @Transactional(readOnly = true)
    PlanView plan(String caller, String username, Integer terms) {
        UserAccount student = users.require(username);
        requireMayRead(caller, student);
        int termCount = terms == null ? DEFAULT_TERMS : terms;
        if (termCount < 1 || termCount > MAX_TERMS) {
            throw ApiException.invalid("INVALID_TERMS", "terms must be from 1 to " + MAX_TERMS + ".");
        }
        int limit = credits.termCreditLimit();
        Integer preferred = repository.preferredMaxCredits(student.id()).orElse(null);

        List<CurriculumCourse> curriculum = repository.curriculum();
        Set<String> completed = new TreeSet<>();
        for (CurriculumCourse c : curriculum) {
            if (c.courseId() != null && completion.isCourseComplete(c.courseId(), student.id())) {
                completed.add(c.code());
            }
        }
        List<TermSlot> slots = new ArrayList<>();
        Term term = Term.firstAfter(clock.instant());
        for (int i = 0; i < termCount; i++) {
            slots.add(new TermSlot(i, term));
            term = term.next();
        }
        List<PlannedCourse> open = new ArrayList<>();
        for (CurriculumCourse c : curriculum) {
            if (!completed.contains(c.code())) {
                Set<String> openPrerequisites = c.prerequisites().stream().filter(p -> !completed.contains(p))
                        .collect(Collectors.toUnmodifiableSet());
                open.add(new PlannedCourse(c, openPrerequisites));
            }
        }
        StudyPlan solved = open.isEmpty() ? empty(slots, limit, preferred) : solve(slots, open, limit, preferred);
        return view(student, slots, solved, completed, limit, preferred);
    }

    private StudyPlan solve(List<TermSlot> slots, List<PlannedCourse> open, int limit, Integer preferred) {
        Solver<StudyPlan> solver = solverFactory.buildSolver();
        return solver.solve(new StudyPlan(slots, open, new StudyPlan.Settings(limit, preferred)));
    }

    private static StudyPlan empty(List<TermSlot> slots, int limit, Integer preferred) {
        StudyPlan plan = new StudyPlan(slots, List.of(), new StudyPlan.Settings(limit, preferred));
        plan.setScore(HardMediumSoftScore.ZERO);
        return plan;
    }

    private PlanView view(UserAccount student, List<TermSlot> slots, StudyPlan plan, Set<String> completed, int limit,
            Integer preferred) {
        Map<Integer, List<PlannedCourse>> byTerm = new LinkedHashMap<>();
        slots.forEach(s -> byTerm.put(s.getIndex(), new ArrayList<>()));
        List<PlannedCourse> unplanned = new ArrayList<>();
        for (PlannedCourse c : plan.getCourses()) {
            if (c.getSlot() == null) {
                unplanned.add(c);
            } else {
                byTerm.get(c.getSlot().getIndex()).add(c);
            }
        }
        List<TermView> terms = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        for (TermSlot slot : slots) {
            List<PlannedCourse> courses = byTerm.get(slot.getIndex());
            courses.sort(Comparator.comparing(PlannedCourse::getCode));
            int sum = courses.stream().mapToInt(PlannedCourse::credits).sum();
            terms.add(new TermView(slot.term().label(), sum, courses.stream()
                    .map(c -> new CourseView(c.getCode(), c.course().title(), c.credits(), c.course().difficulty())).toList()));
            if (preferred != null && sum > preferred) {
                warnings.add(slot.term().label() + ": " + sum + " credits, more than the preferred " + preferred + ".");
            }
            long hard = courses.stream().filter(c -> c.course().hard()).count();
            if (hard > 1) {
                warnings.add(slot.term().label() + ": " + hard + " hard courses in one term.");
            }
        }
        unplanned.sort(Comparator.comparing(PlannedCourse::getCode));
        List<UnplannedView> left = unplanned.stream().map(c -> explain(c, plan, slots, limit)).toList();
        HardMediumSoftScore score = plan.getScore();
        return new PlanView(student.username(), slots.get(0).term().label(), limit, preferred, score.hardScore() == 0,
                score.toString(), List.copyOf(completed), terms, left, warnings);
    }

    /** Why a course is not in the plan (REQ-PLN-05). */
    private static UnplannedView explain(PlannedCourse course, StudyPlan plan, List<TermSlot> slots, int limit) {
        CurriculumCourse c = course.course();
        Map<String, PlannedCourse> byCode = plan.getCourses().stream()
                .collect(Collectors.toMap(PlannedCourse::getCode, p -> p));
        Set<String> missing = new TreeSet<>();
        int earliest = 0;
        for (PlannedCourse other : plan.getCourses()) {
            if (course.requires(other)) {
                if (other.getSlot() == null) {
                    missing.add(other.getCode());
                } else {
                    earliest = Math.max(earliest, other.getSlot().getIndex() + 1);
                }
            }
        }
        if (!missing.isEmpty()) {
            return new UnplannedView(c.code(), c.title(), c.credits(), "PREREQUISITE_NOT_PLANNED",
                    c.code() + " needs " + String.join(", ", missing) + ", which is not in the plan either.");
        }
        Set<Integer> possible = new HashSet<>();
        for (TermSlot slot : slots) {
            if (slot.getIndex() >= earliest && c.offeredIn(slot.term().season())) {
                possible.add(slot.getIndex());
            }
        }
        if (possible.isEmpty()) {
            return new UnplannedView(c.code(), c.title(), c.credits(), "NO_TERM_LEFT", c.code()
                    + " is taught in " + ("BOTH".equals(c.offered()) ? "every term" : c.offered()) + " and must come after its prerequisites;"
                    + " the plan ends before such a term.");
        }
        return new UnplannedView(c.code(), c.title(), c.credits(), "CREDIT_LIMIT", "Every term where " + c.code()
                + " could go is full: " + limit + " credits per term at most.");
    }

    // ---- REQ-PLN-06: preferences

    @Transactional(readOnly = true)
    Preferences preferences(String caller, String username) {
        UserAccount student = users.require(username);
        requireMayRead(caller, student);
        return new Preferences(repository.preferredMaxCredits(student.id()).orElse(null));
    }

    Preferences setPreferences(String caller, String username, Preferences preferences) {
        UserAccount student = users.require(username);
        UserAccount user = users.require(caller);
        if (user.id() != student.id() && !user.siteAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only the student may change their preferences.");
        }
        Integer max = preferences.maxCreditsPerTerm();
        if (max != null && (max < 1 || max > credits.termCreditLimit())) {
            throw ApiException.invalid("INVALID_PREFERENCE",
                    "maxCreditsPerTerm must be from 1 to the term credit limit (" + credits.termCreditLimit() + ").");
        }
        repository.setPreferredMaxCredits(student.id(), max);
        return new Preferences(max);
    }

    /** REQ-PLN-10: the student, their advisor and the site administrator may see the plan. */
    /** May the caller see this student's plan and curriculum? The student, their advisor and the site administrator. */
    void requireMayRead(String caller, UserAccount student) {
        UserAccount user = users.require(caller);
        if (user.id() == student.id() || user.siteAdmin() || advisors.isAdvisorOf(user.id(), student.id())) {
            return;
        }
        throw ApiException.forbidden("FORBIDDEN", "Only the student, their advisor and the site administrator may see this plan.");
    }
}
