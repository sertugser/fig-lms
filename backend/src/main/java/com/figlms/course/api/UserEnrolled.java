package com.figlms.course.api;

import com.figlms.identity.api.Role;

/** Published when staff enrol a user manually (REQ-CRS-05). */
public record UserEnrolled(long courseId, long userId, Role role, long enrolledBy) {
}
