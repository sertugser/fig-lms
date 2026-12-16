package com.figlms.grading.api;

/** Published when a teacher sets a grade of a manual grade item in the gradebook (REQ-GRD-08). */
public record GradeUpdated(long itemId, long courseId, String itemName, long userId, Double grade, double gradeMax,
        long graderId) {
}
