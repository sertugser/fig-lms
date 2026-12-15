package com.figlms.planning.internal;

import ai.timefold.solver.core.api.domain.entity.PlanningEntity;
import ai.timefold.solver.core.api.domain.entity.PlanningPin;
import ai.timefold.solver.core.api.domain.lookup.PlanningId;
import ai.timefold.solver.core.api.domain.variable.PlanningVariable;
import java.util.Set;

/**
 * A curriculum course the student still has to take; the solver chooses its term. No term ({@code null}) means the
 * course does not fit into the plan (REQ-PLN-05).
 */
@PlanningEntity
public class PlannedCourse {

    @PlanningId
    private String code;

    private CurriculumCourse course;

    /** Prerequisites the student has not completed yet: they must be planned in an earlier term. */
    private Set<String> openPrerequisites;

    @PlanningVariable(allowsUnassigned = true)
    private TermSlot slot;

    /** REQ-PLN-14: the student fixed this course to its term; the solver does not move it. */
    @PlanningPin
    private boolean pinned;

    public PlannedCourse() {
    }

    PlannedCourse(CurriculumCourse course, Set<String> openPrerequisites) {
        this.code = course.code();
        this.course = course;
        this.openPrerequisites = openPrerequisites;
    }

    public String getCode() {
        return code;
    }

    CurriculumCourse course() {
        return course;
    }

    int credits() {
        return course.credits();
    }

    boolean requires(PlannedCourse other) {
        return openPrerequisites.contains(other.code);
    }

    /** Fixes the course to {@code slot}. */
    void pinTo(TermSlot slot) {
        this.slot = slot;
        this.pinned = true;
    }

    public boolean isPinned() {
        return pinned;
    }

    public TermSlot getSlot() {
        return slot;
    }

    public void setSlot(TermSlot slot) {
        this.slot = slot;
    }
}
