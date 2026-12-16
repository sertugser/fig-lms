package com.figlms.advising.api;

/** Published when a student asks their advisor to approve an enrolment (REQ-ADV-10). */
public record ApprovalRequested(long requestId, long studentId, long advisorId, long courseId) {
}
