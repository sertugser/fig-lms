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
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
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

    /**
     * Why a planned course is in its term (REQ-PLN-15).
     *
     * @param reason {@code PINNED}: the student fixed it there. {@code EARLIEST}: the first term in which it is taught
     *               after its prerequisites. {@code LATER}: an earlier term was possible, {@code cause} says why it was
     *               not used.
     * @param after  prerequisites planned in earlier terms
     * @param cause  for {@code LATER}: {@code CREDIT_LIMIT}, {@code PREFERENCE}, {@code HARD_COURSES} or
     *               {@code BALANCE}; else {@code null}
     * @param earliest for {@code LATER}: the earliest possible term
     */
    record Why(String reason, List<String> after, String offered, String cause, String earliest) {
    }

    record CourseView(String code, String title, int credits, int difficulty, boolean pinned, Why why) {
    }

    /** @param skipped the student keeps this term free (REQ-PLN-13) */
    record TermView(String term, int credits, boolean skipped, List<CourseView> courses) {
    }

    /** A course left out of the plan, with the reason (REQ-PLN-05). */
    record UnplannedView(String code, String title, int credits, String reason, String message) {
    }

    /**
     * A pinned course that breaks a rule or could not be placed (REQ-PLN-14).
     *
     * @param problems {@code OUTSIDE_PLAN} (the term is not in the plan or is skipped), {@code NOT_OFFERED},
     *                 {@code PREREQUISITE_NOT_BEFORE}, {@code CREDIT_LIMIT}
     */
    record PinConflict(String code, String term, List<String> problems) {
    }

    record PlanView(String student, String firstTerm, int creditLimit, Integer preferredMaxCredits, boolean valid,
            String score, List<String> completed, List<TermView> terms, List<UnplannedView> unplanned,
            List<String> warnings, Preferences settings, Map<String, String> pins, List<PinConflict> pinConflicts) {
    }

    /**
     * The student's plan settings (REQ-PLN-06, REQ-PLN-12, REQ-PLN-13). In a PUT a missing field takes its default:
     * no credit preference, 4 terms, hard courses spread, goal FINISH_EARLY, no skipped term.
     */
    record Preferences(Integer maxCreditsPerTerm, Integer terms, Boolean spreadHardCourses, String goal,
            List<String> skippedTerms) {

        Preferences(Integer maxCreditsPerTerm) {
            this(maxCreditsPerTerm, null, null, null, null);
        }
    }

    record PinRequest(String term) {
    }

    record StudentRef(String username, String fullName) {
    }

    /**
     * REQ-PLN-17: whose plans the caller may open. {@code staff}: the caller is the site administrator or an advisor,
     * so the plan page lets them choose a student instead of planning their own studies.
     */
    record StudentsView(boolean staff, boolean mayChange, List<StudentRef> students) {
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
        PlanningRepository.StoredSettings stored = repository.settings(student.id());
        int termCount = terms != null ? terms : stored.terms() != null ? stored.terms() : DEFAULT_TERMS;
        if (termCount < 1 || termCount > MAX_TERMS) {
            throw ApiException.invalid("INVALID_TERMS", "terms must be from 1 to " + MAX_TERMS + ".");
        }
        int limit = credits.termCreditLimit();
        Integer preferred = stored.maxCreditsPerTerm();
        boolean balanced = GOAL_BALANCED.equals(stored.goal());
        StudyPlan.Settings settings = new StudyPlan.Settings(limit, preferred, stored.spreadHardCourses(), balanced);
        List<String> skipped = repository.skippedTerms(student.id());
        Map<String, String> pins = repository.pins(student.id());

        List<CurriculumCourse> curriculum = repository.curriculum();
        Set<String> completed = completed(curriculum, student.id());
        // REQ-PLN-13: a skipped term does not count, so the plan still has termCount terms to put courses in.
        List<TermSlot> slots = new ArrayList<>();
        Term term = Term.firstAfter(clock.instant());
        for (int active = 0; active < termCount; term = term.next()) {
            boolean skip = skipped.contains(term.label());
            slots.add(new TermSlot(slots.size(), term, skip));
            if (!skip) {
                active++;
            }
        }
        Map<String, TermSlot> slotByLabel = slots.stream().collect(Collectors.toMap(s -> s.term().label(), s -> s));
        List<PlannedCourse> open = new ArrayList<>();
        List<PinConflict> outside = new ArrayList<>();
        for (CurriculumCourse c : curriculum) {
            if (!completed.contains(c.code())) {
                Set<String> openPrerequisites = c.prerequisites().stream().filter(p -> !completed.contains(p))
                        .collect(Collectors.toUnmodifiableSet());
                PlannedCourse course = new PlannedCourse(c, openPrerequisites);
                String pinnedTerm = pins.get(c.code());
                if (pinnedTerm != null) {
                    TermSlot slot = slotByLabel.get(pinnedTerm);
                    if (slot == null || slot.skipped()) {
                        outside.add(new PinConflict(c.code(), pinnedTerm, List.of("OUTSIDE_PLAN")));
                    } else {
                        course.pinTo(slot);
                    }
                }
                open.add(course);
            }
        }
        StudyPlan solved = open.isEmpty() ? empty(slots, settings) : solve(slots, open, settings);
        Preferences shown = new Preferences(preferred, stored.terms() != null ? stored.terms() : DEFAULT_TERMS,
                stored.spreadHardCourses(), stored.goal(), skipped);
        return view(student, slots, solved, completed, settings, shown, pins, outside);
    }

    static final String GOAL_FINISH_EARLY = "FINISH_EARLY";
    static final String GOAL_BALANCED = "BALANCED";

    /** Codes of the curriculum courses the advising module counts as complete for the student (REQ-ADV-05). */
    private Set<String> completed(List<CurriculumCourse> curriculum, long studentId) {
        Set<String> completed = new TreeSet<>();
        for (CurriculumCourse c : curriculum) {
            if (c.courseId() != null && completion.isCourseComplete(c.courseId(), studentId)) {
                completed.add(c.code());
            }
        }
        return completed;
    }

    private StudyPlan solve(List<TermSlot> slots, List<PlannedCourse> open, StudyPlan.Settings settings) {
        Solver<StudyPlan> solver = solverFactory.buildSolver();
        return solver.solve(new StudyPlan(slots, open, settings));
    }

    private static StudyPlan empty(List<TermSlot> slots, StudyPlan.Settings settings) {
        StudyPlan plan = new StudyPlan(slots, List.of(), settings);
        plan.setScore(HardMediumSoftScore.ZERO);
        return plan;
    }

    private PlanView view(UserAccount student, List<TermSlot> slots, StudyPlan plan, Set<String> completed,
            StudyPlan.Settings settings, Preferences shown, Map<String, String> pins, List<PinConflict> outside) {
        int limit = settings.creditLimit();
        Integer preferred = settings.preferredMaxCredits();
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
        Map<Integer, Integer> creditsByTerm = new HashMap<>();
        byTerm.forEach((i, list) -> creditsByTerm.put(i, list.stream().mapToInt(PlannedCourse::credits).sum()));
        List<TermView> terms = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        for (TermSlot slot : slots) {
            List<PlannedCourse> courses = byTerm.get(slot.getIndex());
            courses.sort(Comparator.comparing(PlannedCourse::getCode));
            int sum = creditsByTerm.get(slot.getIndex());
            terms.add(new TermView(slot.term().label(), sum, slot.skipped(), courses.stream()
                    .map(c -> new CourseView(c.getCode(), c.course().title(), c.credits(), c.course().difficulty(),
                            c.isPinned(), why(c, plan, slots, byTerm, creditsByTerm, settings)))
                    .toList()));
            if (preferred != null && sum > preferred) {
                warnings.add(slot.term().label() + ": " + sum + " credits, more than the preferred " + preferred + ".");
            }
            long hard = courses.stream().filter(c -> c.course().hard()).count();
            if (hard > 1 && settings.spreadHardCourses()) {
                warnings.add(slot.term().label() + ": " + hard + " hard courses in one term.");
            }
        }
        unplanned.sort(Comparator.comparing(PlannedCourse::getCode));
        List<UnplannedView> left = unplanned.stream().map(c -> explain(c, plan, slots, limit)).toList();
        List<PinConflict> conflicts = new ArrayList<>(outside);
        for (PlannedCourse c : plan.getCourses()) {
            if (c.isPinned()) {
                List<String> problems = pinProblems(c, plan, creditsByTerm, limit);
                if (!problems.isEmpty()) {
                    conflicts.add(new PinConflict(c.getCode(), c.getSlot().term().label(), problems));
                }
            }
        }
        conflicts.sort(Comparator.comparing(PinConflict::code));
        HardMediumSoftScore score = plan.getScore();
        return new PlanView(student.username(), slots.get(0).term().label(), limit, preferred, score.hardScore() == 0,
                score.toString(), List.copyOf(completed), terms, left, warnings, shown, pins, conflicts);
    }

    /** The hard rules a pinned course breaks where the student put it (REQ-PLN-14). */
    private static List<String> pinProblems(PlannedCourse course, StudyPlan plan, Map<Integer, Integer> creditsByTerm,
            int limit) {
        List<String> problems = new ArrayList<>();
        TermSlot slot = course.getSlot();
        if (!course.course().offeredIn(slot.term().season())) {
            problems.add("NOT_OFFERED");
        }
        for (PlannedCourse other : plan.getCourses()) {
            if (course.requires(other) && (other.getSlot() == null || other.getSlot().getIndex() >= slot.getIndex())) {
                problems.add("PREREQUISITE_NOT_BEFORE");
                break;
            }
        }
        if (creditsByTerm.get(slot.getIndex()) > limit) {
            problems.add("CREDIT_LIMIT");
        }
        return problems;
    }

    /** REQ-PLN-15: why a planned course is in its term. */
    private static Why why(PlannedCourse course, StudyPlan plan, List<TermSlot> slots,
            Map<Integer, List<PlannedCourse>> byTerm, Map<Integer, Integer> creditsByTerm, StudyPlan.Settings settings) {
        CurriculumCourse c = course.course();
        List<String> after = new ArrayList<>();
        int earliest = 0;
        for (PlannedCourse other : plan.getCourses()) {
            if (course.requires(other) && other.getSlot() != null) {
                after.add(other.getCode());
                earliest = Math.max(earliest, other.getSlot().getIndex() + 1);
            }
        }
        after.sort(Comparator.naturalOrder());
        if (course.isPinned()) {
            return new Why("PINNED", after, c.offered(), null, null);
        }
        TermSlot first = firstPossible(slots, earliest, c);
        if (first == null || first.getIndex() >= course.getSlot().getIndex()) {
            return new Why("EARLIEST", after, c.offered(), null, null);
        }
        return new Why("LATER", after, c.offered(), laterCause(c, first, byTerm, creditsByTerm, settings),
                first.term().label());
    }

    /** The first term from {@code earliest} that is not skipped and in which the course is taught, or {@code null}. */
    private static TermSlot firstPossible(List<TermSlot> slots, int earliest, CurriculumCourse c) {
        for (TermSlot slot : slots) {
            if (!slot.skipped() && slot.getIndex() >= earliest && c.offeredIn(slot.term().season())) {
                return slot;
            }
        }
        return null;
    }

    /** Why the earliest possible term {@code first} was not used. */
    private static String laterCause(CurriculumCourse c, TermSlot first, Map<Integer, List<PlannedCourse>> byTerm,
            Map<Integer, Integer> creditsByTerm, StudyPlan.Settings settings) {
        int there = creditsByTerm.get(first.getIndex()) + c.credits();
        if (there > settings.creditLimit()) {
            return "CREDIT_LIMIT";
        }
        if (settings.preferredMaxCredits() != null && there > settings.preferredMaxCredits()) {
            return "PREFERENCE";
        }
        if (settings.spreadHardCourses() && c.hard()
                && byTerm.get(first.getIndex()).stream().anyMatch(o -> o.course().hard())) {
            return "HARD_COURSES";
        }
        return "BALANCE";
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

    // ---- REQ-PLN-17: the students whose plans the caller may open

    @Transactional(readOnly = true)
    StudentsView students(String caller) {
        UserAccount user = users.require(caller);
        List<Long> ids = user.siteAdmin() ? advisors.advisedStudents() : advisors.studentsOf(user.id());
        boolean staff = user.siteAdmin() || !ids.isEmpty();
        List<StudentRef> students = ids.stream().map(users::findById).flatMap(Optional::stream)
                .map(s -> new StudentRef(s.username(), s.fullName())).sorted(Comparator.comparing(StudentRef::username))
                .toList();
        return new StudentsView(staff, user.siteAdmin(), students);
    }

    // ---- REQ-PLN-06, REQ-PLN-12, REQ-PLN-13: settings

    @Transactional(readOnly = true)
    Preferences preferences(String caller, String username) {
        UserAccount student = users.require(username);
        requireMayRead(caller, student);
        PlanningRepository.StoredSettings s = repository.settings(student.id());
        return new Preferences(s.maxCreditsPerTerm(), s.terms() != null ? s.terms() : DEFAULT_TERMS,
                s.spreadHardCourses(), s.goal(), repository.skippedTerms(student.id()));
    }

    Preferences setPreferences(String caller, String username, Preferences preferences) {
        UserAccount student = requireMayChange(caller, username);
        Integer max = preferences.maxCreditsPerTerm();
        if (max != null && (max < 1 || max > credits.termCreditLimit())) {
            throw ApiException.invalid("INVALID_PREFERENCE",
                    "maxCreditsPerTerm must be from 1 to the term credit limit (" + credits.termCreditLimit() + ").");
        }
        Integer terms = preferences.terms();
        if (terms != null && (terms < 1 || terms > MAX_TERMS)) {
            throw ApiException.invalid("INVALID_TERMS", "terms must be from 1 to " + MAX_TERMS + ".");
        }
        String goal = validGoal(preferences.goal());
        Set<String> skipped = validSkippedTerms(preferences.skippedTerms());
        boolean spread = preferences.spreadHardCourses() == null || preferences.spreadHardCourses();
        repository.saveSettings(student.id(), new PlanningRepository.StoredSettings(max, terms, spread, goal));
        repository.setSkippedTerms(student.id(), skipped);
        return new Preferences(max, terms != null ? terms : DEFAULT_TERMS, spread, goal, List.copyOf(skipped));
    }

    private static String validGoal(String goal) {
        String value = goal == null ? GOAL_FINISH_EARLY : goal;
        if (!GOAL_FINISH_EARLY.equals(value) && !GOAL_BALANCED.equals(value)) {
            throw ApiException.invalid("INVALID_GOAL", "goal must be FINISH_EARLY or BALANCED.");
        }
        return value;
    }

    /** REQ-PLN-13: at most 8 terms, each written like 2027-FALL and not started yet. */
    private Set<String> validSkippedTerms(List<String> terms) {
        Set<String> skipped = new TreeSet<>(terms == null ? List.of() : terms);
        if (skipped.size() > MAX_TERMS) {
            throw ApiException.invalid("INVALID_SKIPPED_TERM", "At most " + MAX_TERMS + " terms can be skipped.");
        }
        Term first = Term.firstAfter(clock.instant());
        for (String label : skipped) {
            if (parseTerm(label, "INVALID_SKIPPED_TERM").compareTo(first) < 0) {
                throw ApiException.invalid("INVALID_SKIPPED_TERM", label + " has already started.");
            }
        }
        return skipped;
    }

    // ---- REQ-PLN-14: pinned courses

    Map<String, String> pin(String caller, String username, String code, PinRequest request) {
        UserAccount student = requireMayChange(caller, username);
        List<CurriculumCourse> curriculum = repository.curriculum();
        CurriculumCourse course = curriculum.stream().filter(c -> c.code().equals(code)).findFirst()
                .orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "No curriculum course " + code + "."));
        if (completed(curriculum, student.id()).contains(code)) {
            throw ApiException.invalid("PIN_COMPLETED", code + " is already completed.");
        }
        Term term = parseTerm(request == null ? null : request.term(), "INVALID_PIN_TERM");
        if (term.compareTo(Term.firstAfter(clock.instant())) < 0) {
            throw ApiException.invalid("INVALID_PIN_TERM", term.label() + " has already started.");
        }
        if (!course.offeredIn(term.season())) {
            throw ApiException.invalid("PIN_NOT_OFFERED", code + " is not taught in " + term.season() + " terms.");
        }
        repository.pin(student.id(), code, term.label());
        return repository.pins(student.id());
    }

    Map<String, String> unpin(String caller, String username, String code) {
        UserAccount student = requireMayChange(caller, username);
        repository.unpin(student.id(), code);
        return repository.pins(student.id());
    }

    private static Term parseTerm(String label, String errorCode) {
        Matcher m = label == null ? null : TERM_LABEL.matcher(label);
        if (m == null || !m.matches()) {
            throw ApiException.invalid(errorCode, "A term is written like 2027-SPRING or 2027-FALL.");
        }
        return new Term(Integer.parseInt(m.group(1)), Term.Season.valueOf(m.group(2)));
    }

    private static final Pattern TERM_LABEL = Pattern.compile("(\\d{4})-(SPRING|FALL)");

    /** REQ-PLN-10: only the student and the site administrator may change the plan settings. */
    private UserAccount requireMayChange(String caller, String username) {
        UserAccount student = users.require(username);
        UserAccount user = users.require(caller);
        if (user.id() != student.id() && !user.siteAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only the student may change their preferences.");
        }
        return student;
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
