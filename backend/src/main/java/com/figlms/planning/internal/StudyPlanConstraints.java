package com.figlms.planning.internal;

import static ai.timefold.solver.core.api.score.stream.ConstraintCollectors.count;
import static ai.timefold.solver.core.api.score.stream.ConstraintCollectors.sum;

import ai.timefold.solver.core.api.score.buildin.hardmediumsoft.HardMediumSoftScore;
import ai.timefold.solver.core.api.score.stream.Constraint;
import ai.timefold.solver.core.api.score.stream.ConstraintFactory;
import ai.timefold.solver.core.api.score.stream.ConstraintProvider;
import ai.timefold.solver.core.api.score.stream.Joiners;

/**
 * The rules of a study plan, one method per requirement. Hard rules make a plan invalid, the medium rule leaves as few
 * courses out as possible, and the soft rules are the "nice to have" preferences of the teacher's brief.
 */
public class StudyPlanConstraints implements ConstraintProvider {

    /** Penalty per credit above the student's preferred credits per term (REQ-PLN-06). */
    static final int PREFERRED_CREDITS_WEIGHT = 10;
    /** Penalty per extra hard course in a term (REQ-PLN-07). */
    static final int HARD_COURSES_WEIGHT = 20;

    @Override
    public Constraint[] defineConstraints(ConstraintFactory factory) {
        return new Constraint[] {
                prerequisitesFirst(factory),
                termCreditLimit(factory),
                offeredTerm(factory),
                everyCoursePlanned(factory),
                preferredCredits(factory),
                spreadHardCourses(factory),
                balanceCredits(factory),
                finishEarly(factory) };
    }

    /** REQ-PLN-02: an open prerequisite is planned in an earlier term. A prerequisite left out of the plan breaks it too. */
    Constraint prerequisitesFirst(ConstraintFactory factory) {
        return factory.forEach(PlannedCourse.class)
                .join(factory.forEachIncludingUnassigned(PlannedCourse.class), Joiners.filtering(PlannedCourse::requires))
                .filter((course, prerequisite) -> prerequisite.getSlot() == null
                        || prerequisite.getSlot().getIndex() >= course.getSlot().getIndex())
                .penalize(HardMediumSoftScore.ONE_HARD)
                .asConstraint("Prerequisites first");
    }

    /** REQ-PLN-03: the credits of a term stay within the term credit limit (REQ-ADV-11). */
    Constraint termCreditLimit(ConstraintFactory factory) {
        return factory.forEach(PlannedCourse.class)
                .groupBy(PlannedCourse::getSlot, sum(PlannedCourse::credits))
                .join(StudyPlan.Settings.class)
                .filter((slot, credits, settings) -> credits > settings.creditLimit())
                .penalize(HardMediumSoftScore.ONE_HARD, (slot, credits, settings) -> credits - settings.creditLimit())
                .asConstraint("Term credit limit");
    }

    /** REQ-PLN-04: a course is planned only in a term in which it is taught. */
    Constraint offeredTerm(ConstraintFactory factory) {
        return factory.forEach(PlannedCourse.class)
                .filter(course -> !course.course().offeredIn(course.getSlot().term().season()))
                .penalize(HardMediumSoftScore.ONE_HARD)
                .asConstraint("Offered term");
    }

    /** REQ-PLN-05: as few courses as possible are left out of the plan. */
    Constraint everyCoursePlanned(ConstraintFactory factory) {
        return factory.forEachIncludingUnassigned(PlannedCourse.class)
                .filter(course -> course.getSlot() == null)
                .penalize(HardMediumSoftScore.ONE_MEDIUM)
                .asConstraint("Every course planned");
    }

    /** REQ-PLN-06: no more credits in a term than the student prefers. */
    Constraint preferredCredits(ConstraintFactory factory) {
        return factory.forEach(PlannedCourse.class)
                .groupBy(PlannedCourse::getSlot, sum(PlannedCourse::credits))
                .join(StudyPlan.Settings.class)
                .filter((slot, credits, settings) -> settings.preferredMaxCredits() != null
                        && credits > settings.preferredMaxCredits())
                .penalize(HardMediumSoftScore.ofSoft(PREFERRED_CREDITS_WEIGHT),
                        (slot, credits, settings) -> credits - settings.preferredMaxCredits())
                .asConstraint("Preferred credits per term");
    }

    /** REQ-PLN-07: at most one hard course per term, unless the student switched this rule off (REQ-PLN-12). */
    Constraint spreadHardCourses(ConstraintFactory factory) {
        return factory.forEach(PlannedCourse.class)
                .filter(course -> course.course().hard())
                .groupBy(PlannedCourse::getSlot, count())
                .filter((slot, count) -> count > 1)
                .join(StudyPlan.Settings.class)
                .filter((slot, count, settings) -> settings.spreadHardCourses())
                .penalize(HardMediumSoftScore.ofSoft(HARD_COURSES_WEIGHT), (slot, count, settings) -> count - 1)
                .asConstraint("Spread hard courses");
    }

    /**
     * REQ-PLN-12, goal BALANCED: the square of each term's credits, so two terms of 12 cost less than one of 18 and one
     * of 6, and the plan spreads its credits evenly over all its terms.
     */
    Constraint balanceCredits(ConstraintFactory factory) {
        return factory.forEach(PlannedCourse.class)
                .groupBy(PlannedCourse::getSlot, sum(PlannedCourse::credits))
                .join(StudyPlan.Settings.class)
                .filter((slot, credits, settings) -> settings.balanced())
                .penalize(HardMediumSoftScore.ONE_SOFT, (slot, credits, settings) -> credits * credits)
                .asConstraint("Balance credits");
    }

    /** REQ-PLN-08: take courses as early as possible, so the student finishes early. */
    Constraint finishEarly(ConstraintFactory factory) {
        return factory.forEach(PlannedCourse.class)
                .penalize(HardMediumSoftScore.ONE_SOFT, course -> course.getSlot().getIndex())
                .asConstraint("Finish early");
    }
}
