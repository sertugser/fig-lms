package com.figlms.course.api;

/** Published when an announcement is posted to a course (REQ-CRS-11). */
public record AnnouncementPosted(long announcementId, long courseId, String subject, long authorId) {
}
