/**
 * Notifications: the in-app notification centre (REQ-NTF-01..03). It listens to the events of the other modules
 * (assignments, grades, announcements, enrolment, advisor approval and assignment, forum posts, calendar events) and
 * keeps a read/unread inbox for each user, as Moodle's message processor "popup" (notifications drawer).
 *
 * <p>Other modules may only use the {@code api} package. Everything else (for example
 * {@code internal}) is private to this module; {@code ModularityTest} fails the build otherwise.
 */
@org.springframework.modulith.ApplicationModule(displayName = "notification")
package com.figlms.notification;
