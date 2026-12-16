package com.figlms.advising.api;

import java.util.List;

/** Who advises whom (REQ-ADV-10). Every student has at most one advisor. */
public interface AdvisorDirectory {

    /** {@code true} if {@code advisorId} is the advisor of {@code studentId}. */
    boolean isAdvisorOf(long advisorId, long studentId);

    /** {@code true} if {@code userId} advises at least one student. */
    boolean isAdvisor(long userId);

    /** Ids of the students {@code advisorId} advises. */
    List<Long> studentsOf(long advisorId);

    /** Ids of every student who has an advisor. */
    List<Long> advisedStudents();
}
