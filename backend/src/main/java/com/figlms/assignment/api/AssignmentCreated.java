package com.figlms.assignment.api;

import java.time.Instant;

/** Published when a teacher adds an assignment (REQ-ASG-01); {@code dueDate} is null when it has none. */
public record AssignmentCreated(long assignmentId, long courseId, String name, Instant dueDate, long createdBy) {
}
