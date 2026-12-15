package com.figlms.advising.api;

/** Published when the advisor (or the site administrator) decides an approval request (REQ-ADV-10). */
public record ApprovalDecided(long requestId, long studentId, long courseId, boolean approved, long decidedBy,
        String note) {
}
