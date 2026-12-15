package com.figlms.planning.internal;

import ai.timefold.solver.core.api.domain.solution.PlanningEntityCollectionProperty;
import ai.timefold.solver.core.api.domain.solution.PlanningScore;
import ai.timefold.solver.core.api.domain.solution.PlanningSolution;
import ai.timefold.solver.core.api.domain.solution.ProblemFactCollectionProperty;
import ai.timefold.solver.core.api.domain.solution.ProblemFactProperty;
import ai.timefold.solver.core.api.domain.valuerange.ValueRangeProvider;
import ai.timefold.solver.core.api.score.buildin.hardmediumsoft.HardMediumSoftScore;
import java.util.List;

/**
 * The planning problem and its solution. Score levels (ADR-0003): hard = rules that make a plan invalid
 * (REQ-PLN-02..04), medium = courses left out of the plan (REQ-PLN-05), soft = preferences (REQ-PLN-06..08).
 * A plan is valid when the hard score is 0.
 */
@PlanningSolution
public class StudyPlan {

    /**
     * Limits and switches the constraints read.
     *
     * @param spreadHardCourses REQ-PLN-07 on or off
     * @param balanced          REQ-PLN-12: spread credits evenly instead of only finishing early
     */
    public record Settings(int creditLimit, Integer preferredMaxCredits, boolean spreadHardCourses, boolean balanced) {

        Settings(int creditLimit, Integer preferredMaxCredits) {
            this(creditLimit, preferredMaxCredits, true, false);
        }
    }

    /** Every term of the plan, skipped ones included. */
    @ProblemFactCollectionProperty
    private List<TermSlot> slots;

    /** The terms a course may go to: every term that is not skipped (REQ-PLN-13). */
    @ValueRangeProvider
    private List<TermSlot> usableSlots;

    @PlanningEntityCollectionProperty
    private List<PlannedCourse> courses;

    @ProblemFactProperty
    private Settings settings;

    @PlanningScore
    private HardMediumSoftScore score;

    public StudyPlan() {
    }

    StudyPlan(List<TermSlot> slots, List<PlannedCourse> courses, Settings settings) {
        this.slots = slots;
        this.usableSlots = slots.stream().filter(s -> !s.skipped()).toList();
        this.courses = courses;
        this.settings = settings;
    }

    public List<TermSlot> getSlots() {
        return slots;
    }

    public List<TermSlot> getUsableSlots() {
        return usableSlots;
    }

    public List<PlannedCourse> getCourses() {
        return courses;
    }

    public Settings getSettings() {
        return settings;
    }

    public HardMediumSoftScore getScore() {
        return score;
    }

    public void setScore(HardMediumSoftScore score) {
        this.score = score;
    }
}
