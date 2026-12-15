package com.figlms.assignment.api;

/** Published when a grader grades the latest attempt of a student (REQ-ASG-02); {@code grade} null removes it. */
public record AssignmentGraded(long assignmentId, long courseId, String name, long studentId, Double grade,
        double maxGrade, long graderId) {
}
