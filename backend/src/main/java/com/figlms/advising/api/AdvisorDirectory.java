package com.figlms.advising.api;

/** Who advises whom (REQ-ADV-10). Every student has at most one advisor. */
public interface AdvisorDirectory {

    /** {@code true} if {@code advisorId} is the advisor of {@code studentId}. */
    boolean isAdvisorOf(long advisorId, long studentId);

    /** {@code true} if {@code userId} advises at least one student. */
    boolean isAdvisor(long userId);
}
