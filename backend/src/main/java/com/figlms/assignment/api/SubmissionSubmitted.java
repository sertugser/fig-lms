package com.figlms.assignment.api;

/** Published when a student's submission is submitted for grading (REQ-ASG-04). */
public record SubmissionSubmitted(long assignmentId, long courseId, String name, long studentId) {
}
