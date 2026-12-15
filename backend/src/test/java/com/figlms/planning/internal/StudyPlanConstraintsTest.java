package com.figlms.planning.internal;

import ai.timefold.solver.test.api.score.stream.ConstraintVerifier;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * The soft rules of REQ-PLN-06..08 one by one, on data where each of them decides something. {@code penalizesBy}
 * counts the match weight; the constraint weight (20 for hard courses, 10 per credit) is applied on top.
 */
class StudyPlanConstraintsTest {

    private final ConstraintVerifier<StudyPlanConstraints, StudyPlan> verifier = ConstraintVerifier
            .build(new StudyPlanConstraints(), StudyPlan.class, PlannedCourse.class);

    private static final TermSlot FIRST = new TermSlot(0, new Term(2027, Term.Season.SPRING));
    /** The defaults: hard courses spread, goal FINISH_EARLY. */
    private static final StudyPlan.Settings ON = new StudyPlan.Settings(30, null);

    private static final TermSlot SECOND = new TermSlot(1, new Term(2027, Term.Season.FALL));

    private static PlannedCourse course(String code, int credits, int difficulty, TermSlot slot) {
        PlannedCourse c = new PlannedCourse(new CurriculumCourse(code, code, credits, "BOTH", difficulty, null, Set.of()),
                Set.of());
        c.setSlot(slot);
        return c;
    }

    @Test
    void secondHardCourseInATermIsPenalised() {
        verifier.verifyThat(StudyPlanConstraints::spreadHardCourses)
                .given(ON, course("H1", 6, 3, FIRST), course("H2", 6, 3, FIRST), course("L1", 5, 1, FIRST))
                .penalizesBy(1);
        verifier.verifyThat(StudyPlanConstraints::spreadHardCourses)
                .given(ON, course("H1", 6, 3, FIRST), course("H2", 6, 3, SECOND))
                .penalizes(0);
    }

    @Test
    void hardCoursesTogetherAreFineWhenTheStudentSwitchedTheRuleOff() {
        verifier.verifyThat(StudyPlanConstraints::spreadHardCourses)
                .given(new StudyPlan.Settings(30, null, false, false), course("H1", 6, 3, FIRST), course("H2", 6, 3, FIRST))
                .penalizes(0);
    }

    @Test
    void balancedGoalPenalisesTheSquareOfEachTermsCredits() {
        // 12 + 0 -> 144; 6 + 6 -> 72: the even split costs less.
        verifier.verifyThat(StudyPlanConstraints::balanceCredits)
                .given(new StudyPlan.Settings(30, null, true, true), course("A", 6, 1, FIRST), course("B", 6, 1, FIRST))
                .penalizesBy(144);
        verifier.verifyThat(StudyPlanConstraints::balanceCredits)
                .given(new StudyPlan.Settings(30, null, true, true), course("A", 6, 1, FIRST), course("B", 6, 1, SECOND))
                .penalizesBy(72);
        verifier.verifyThat(StudyPlanConstraints::balanceCredits)
                .given(ON, course("A", 6, 1, FIRST), course("B", 6, 1, FIRST))
                .penalizes(0);
    }

    @Test
    void creditsAboveThePreferenceArePenalisedPerCredit() {
        verifier.verifyThat(StudyPlanConstraints::preferredCredits)
                .given(new StudyPlan.Settings(30, 10), course("A", 6, 1, FIRST), course("B", 6, 1, FIRST),
                        course("C", 5, 1, SECOND))
                .penalizesBy(2);
        verifier.verifyThat(StudyPlanConstraints::preferredCredits)
                .given(new StudyPlan.Settings(30, null), course("A", 6, 1, FIRST), course("B", 6, 1, FIRST))
                .penalizes(0);
    }

    @Test
    void laterTermsArePenalisedMore() {
        verifier.verifyThat(StudyPlanConstraints::finishEarly)
                .given(course("A", 6, 1, FIRST), course("B", 6, 1, SECOND))
                .penalizesBy(1);
    }
}
