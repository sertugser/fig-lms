/**
 * Activities and resources besides assignments (REQ-ACT-01..05): quiz, forum, page, file and URL, added to a course
 * section as Moodle's "Add an activity or resource" does.
 *
 * <p>Other modules may only use the {@code api} package. Everything else (for example
 * {@code internal}) is private to this module; {@code ModularityTest} fails the build otherwise.
 */
@org.springframework.modulith.ApplicationModule(displayName = "activity")
package com.figlms.activity;
