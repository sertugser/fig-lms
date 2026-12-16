package com.figlms.calendar.api;

import java.time.Instant;

/**
 * Published when a course or site event is added (REQ-CAL-02, REQ-CAL-03), once for a whole weekly series.
 *
 * @param courseId null for a site event
 * @param repeats  how many weekly events the series has (1 for a single event)
 */
public record CalendarEventAdded(long eventId, String type, Long courseId, String name, Instant start, long addedBy,
        int repeats) {
}
