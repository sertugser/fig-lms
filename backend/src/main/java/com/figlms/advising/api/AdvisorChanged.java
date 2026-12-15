package com.figlms.advising.api;

import java.time.Instant;

/**
 * Published when the site administrator gives a student an advisor, changes it or removes it (REQ-ADV-12).
 *
 * @param previousAdvisorId null when the student had no advisor
 * @param advisorId         null when the advisor was removed
 */
public record AdvisorChanged(long studentId, Long previousAdvisorId, Long advisorId, long changedBy, Instant at) {
}
