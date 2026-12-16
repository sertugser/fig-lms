/**
 * Calendar: user, course and site events with weekly repeats (REQ-CAL-01..03), Moodle's calendar without the
 * activity events, which the user interface reads from their own modules.
 *
 * <p>Other modules may only use the {@code api} package. Everything else (for example
 * {@code internal}) is private to this module; {@code ModularityTest} fails the build otherwise.
 */
@org.springframework.modulith.ApplicationModule(displayName = "calendar")
package com.figlms.calendar;
