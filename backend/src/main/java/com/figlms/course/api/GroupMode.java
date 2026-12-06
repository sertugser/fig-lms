package com.figlms.course.api;

/**
 * A course's group mode (REQ-CRS-14), Moodle's {@code groupmode}: no groups, separate groups (a member sees only the
 * members of their own groups, unless they may access all groups) or visible groups (everyone may look at every group).
 */
public enum GroupMode {
    NONE, SEPARATE, VISIBLE
}
