package com.figlms.notification.internal;

/** What a notification is about. The interface has a text for each (locales, {@code notification.type.*}). */
enum NotificationType {
    /** A new assignment in one of the student's courses. */
    ASSIGNMENT_CREATED,
    /** A student submitted: for the graders of the course (Moodle "sendnotifications"). */
    ASSIGNMENT_SUBMITTED,
    /** The student's assignment was graded. */
    ASSIGNMENT_GRADED,
    /** A teacher set a grade in the gradebook. */
    GRADE_UPDATED,
    /** A new announcement in one of the user's courses (Moodle's Announcements forum). */
    ANNOUNCEMENT,
    /** Staff enrolled the user in a course. */
    ENROLLED,
    /** A student asks the advisor for approval. */
    APPROVAL_REQUESTED,
    /** The advisor decided the student's request. */
    APPROVAL_DECIDED,
    /** The student got an advisor, or their advisor changed or was removed. */
    ADVISOR_CHANGED,
    /** The advisor got a new student. */
    ADVISEE_ADDED,
    /** A new post in a forum discussion the user took part in, or a new discussion for the course's staff. */
    FORUM_POST,
    /** A new course or site event in the calendar. */
    CALENDAR_EVENT
}
