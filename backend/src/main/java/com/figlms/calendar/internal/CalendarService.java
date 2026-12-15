package com.figlms.calendar.internal;

import com.figlms.ApiException;
import com.figlms.calendar.api.CalendarEventAdded;
import com.figlms.calendar.internal.EventRepository.EventRow;
import com.figlms.calendar.internal.EventRepository.Type;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseSummary;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Calendar events (REQ-CAL-01..03), as Moodle's {@code calendar/event.php} with the event types user, course and
 * site. Every logged-in user keeps their own user events ({@code moodle/calendar:manageownentries}); staff with
 * {@code moodle/calendar:manageentries} add events to their course, which everyone enrolled sees; the site
 * administrator adds site events, which everyone sees. An event may repeat weekly (Moodle "Repeat weekly, creating
 * altogether N events"); a change or delete applies to one event or to the whole series.
 */
@Service
@Transactional
class CalendarService {

    static final int MAX_REPEATS = 52;
    /** Longest window one request may ask for. */
    static final Duration MAX_WINDOW = Duration.ofDays(400);

    record EventInput(String type, String name, String description, String location, String course, Instant start,
            Integer durationMinutes, Integer repeats) {
    }

    record EventView(long id, String type, String name, String description, String location, String course,
            String courseName, Instant start, Instant end, int durationMinutes, Long repeatId, int seriesSize,
            String owner, String ownerName, boolean canEdit) {
    }

    record CourseOption(String shortname, String fullname) {
    }

    /** What the caller may add: always user events, course events in these courses, site events for the admin. */
    record Options(boolean user, boolean site, List<CourseOption> courses) {
    }

    private final EventRepository repository;
    private final CourseCatalog courses;
    private final AccessControl access;
    private final UserDirectory users;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    CalendarService(EventRepository repository, CourseCatalog courses, AccessControl access, UserDirectory users,
            ApplicationEventPublisher events, Clock clock) {
        this.repository = repository;
        this.courses = courses;
        this.access = access;
        this.users = users;
        this.events = events;
        this.clock = clock;
    }

    // ---- reading

    @Transactional(readOnly = true)
    List<EventView> list(String caller, Instant from, Instant to) {
        UserAccount user = users.require(caller);
        if (from == null || to == null || !to.isAfter(from)) {
            throw ApiException.invalid("INVALID_WINDOW", "Give from and to, with to after from.");
        }
        if (Duration.between(from, to).compareTo(MAX_WINDOW) > 0) {
            throw ApiException.invalid("INVALID_WINDOW", "Ask for at most 400 days at once.");
        }
        Map<Long, CourseSummary> mine = myCourses(user);
        List<EventRow> rows = repository.visible(user.id(), mine.keySet(), from, to);
        Map<Long, UserAccount> owners = owners(rows);
        return rows.stream().map(r -> view(caller, user, r, mine, owners)).toList();
    }

    @Transactional(readOnly = true)
    EventView get(String caller, long id) {
        UserAccount user = users.require(caller);
        EventRow row = requireVisible(user, id);
        return view(caller, user, row, myCourses(user), owners(List.of(row)));
    }

    @Transactional(readOnly = true)
    Options options(String caller) {
        UserAccount user = users.require(caller);
        List<CourseOption> list = courses.all().stream()
                .filter(c -> access.has(caller, c.id(), Capability.CALENDAR_MANAGE_ENTRIES))
                .map(c -> new CourseOption(c.shortname(), c.fullname())).toList();
        return new Options(true, user.siteAdmin(), list);
    }

    // ---- changing

    List<EventView> create(String caller, EventInput in) {
        UserAccount user = users.require(caller);
        if (in == null) {
            throw ApiException.invalid("INVALID_REQUEST", "Send the event.");
        }
        Type type = type(in.type());
        Long courseId = null;
        switch (type) {
            case USER -> {
            }
            case COURSE -> {
                if (in.course() == null || in.course().isBlank()) {
                    throw ApiException.invalid("COURSE_REQUIRED", "Choose the course of the event.");
                }
                CourseSummary course = courses.require(in.course());
                requireManage(caller, course.id());
                courseId = course.id();
            }
            case SITE -> requireSiteAdmin(user);
        }
        String name = name(in.name());
        String description = text(in.description(), 10_000, "description");
        String location = text(in.location(), 255, "location");
        if (in.start() == null) {
            throw ApiException.invalid("START_REQUIRED", "Choose when the event starts.");
        }
        long duration = duration(in.durationMinutes());
        int repeats = in.repeats() == null ? 1 : in.repeats();
        if (repeats < 1 || repeats > MAX_REPEATS) {
            throw ApiException.invalid("INVALID_REPEATS", "An event can repeat from 1 to " + MAX_REPEATS + " times.");
        }
        Instant now = clock.instant();
        List<Long> ids = new ArrayList<>();
        Long repeatId = null;
        for (int i = 0; i < repeats; i++) {
            Instant start = in.start().plus(Duration.ofDays(7L * i));
            long id = repository.insert(new EventRow(0, type, name, description, location, courseId, user.id(), start,
                    duration, repeatId, now, now), now);
            if (repeats > 1 && repeatId == null) {
                repeatId = id;
                repository.setRepeat(id, id);
            }
            ids.add(id);
        }
        if (type != Type.USER) {
            events.publishEvent(new CalendarEventAdded(ids.get(0), type.name(), courseId, name, in.start(), user.id(), repeats));
        }
        Map<Long, CourseSummary> mine = myCourses(user);
        return ids.stream().map(id -> repository.find(id).orElseThrow())
                .map(r -> view(caller, user, r, mine, owners(List.of(r)))).toList();
    }

    /**
     * Changes one event, or every event of its series ({@code series}): name, description, location and duration as
     * given; a new start moves every event of the series by the same amount (Moodle keeps the weekly rhythm).
     */
    List<EventView> update(String caller, long id, EventInput in, boolean series) {
        UserAccount user = users.require(caller);
        EventRow row = requireVisible(user, id);
        requireEdit(caller, user, row);
        requireSameTypeAndCourse(row, in);
        String name = in.name() == null ? row.name() : name(in.name());
        String description = in.description() == null ? row.description() : text(in.description(), 10_000, "description");
        String location = in.location() == null ? row.location() : text(in.location(), 255, "location");
        long duration = in.durationMinutes() == null ? row.durationSeconds() : duration(in.durationMinutes());
        Duration shift = in.start() == null ? Duration.ZERO : Duration.between(row.startAt(), in.start());
        List<EventRow> targets = series && row.repeatId() != null ? repository.series(row.repeatId()) : List.of(row);
        Instant now = clock.instant();
        for (EventRow t : targets) {
            repository.update(new EventRow(t.id(), t.type(), name, description, location, t.courseId(), t.userId(),
                    t.startAt().plus(shift), duration, t.repeatId(), t.timeCreated(), now), now);
        }
        if (!series && row.repeatId() != null && !shift.isZero()) {
            // A single event moved out of its weekly rhythm leaves the series (Moodle does the same).
            repository.setRepeat(row.id(), null);
        }
        Map<Long, CourseSummary> mine = myCourses(user);
        return targets.stream().map(t -> repository.find(t.id()).orElseThrow())
                .map(r -> view(caller, user, r, mine, owners(List.of(r)))).toList();
    }

    private void requireSameTypeAndCourse(EventRow row, EventInput in) {
        if (in.type() != null && type(in.type()) != row.type()) {
            throw ApiException.invalid("TYPE_CANNOT_CHANGE", "The type of an event cannot be changed.");
        }
        if (in.course() != null && row.courseId() != null
                && !courses.require(in.course()).equals(courses.findById(row.courseId()).orElse(null))) {
            throw ApiException.invalid("COURSE_CANNOT_CHANGE", "The course of an event cannot be changed.");
        }
    }

    /** Deletes one event, or its whole series; answers how many were deleted. */
    int delete(String caller, long id, boolean series) {
        UserAccount user = users.require(caller);
        EventRow row = requireVisible(user, id);
        requireEdit(caller, user, row);
        List<EventRow> targets = series && row.repeatId() != null ? repository.series(row.repeatId()) : List.of(row);
        targets.forEach(t -> repository.delete(t.id()));
        return targets.size();
    }

    // ---- rules

    private EventRow requireVisible(UserAccount user, long id) {
        EventRow row = repository.find(id).orElseThrow(CalendarService::notFound);
        boolean visible = switch (row.type()) {
            case USER -> row.userId() == user.id();
            case SITE -> true;
            case COURSE -> user.siteAdmin() || access.isEnrolled(user.id(), row.courseId(), true);
        };
        if (!visible) {
            throw notFound();
        }
        return row;
    }

    private boolean canEdit(String caller, UserAccount user, EventRow row) {
        return switch (row.type()) {
            case USER -> row.userId() == user.id();
            case SITE -> user.siteAdmin();
            case COURSE -> access.has(caller, row.courseId(), Capability.CALENDAR_MANAGE_ENTRIES);
        };
    }

    private void requireEdit(String caller, UserAccount user, EventRow row) {
        if (!canEdit(caller, user, row)) {
            throw ApiException.forbidden("FORBIDDEN", "You may not change this event.");
        }
    }

    private void requireManage(String caller, long courseId) {
        if (!access.has(caller, courseId, Capability.CALENDAR_MANAGE_ENTRIES)) {
            throw ApiException.forbidden("FORBIDDEN", "You may not add events to this course.");
        }
    }

    private static void requireSiteAdmin(UserAccount user) {
        if (!user.siteAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only the site administrator adds site events.");
        }
    }

    private Map<Long, CourseSummary> myCourses(UserAccount user) {
        return courses.all().stream().filter(c -> access.isEnrolled(user.id(), c.id(), true))
                .collect(Collectors.toMap(CourseSummary::id, Function.identity()));
    }

    private Map<Long, UserAccount> owners(List<EventRow> rows) {
        return rows.stream().map(EventRow::userId).distinct().map(users::findById).flatMap(java.util.Optional::stream)
                .collect(Collectors.toMap(UserAccount::id, Function.identity()));
    }

    private EventView view(String caller, UserAccount user, EventRow r, Map<Long, CourseSummary> mine,
            Map<Long, UserAccount> owners) {
        CourseSummary course = r.courseId() == null ? null
                : mine.getOrDefault(r.courseId(), courses.findById(r.courseId()).orElse(null));
        UserAccount owner = owners.get(r.userId());
        int seriesSize = r.repeatId() == null ? 1 : repository.series(r.repeatId()).size();
        return new EventView(r.id(), r.type().name(), r.name(), r.description(), r.location(),
                course == null ? null : course.shortname(), course == null ? null : course.fullname(), r.startAt(),
                r.startAt().plusSeconds(r.durationSeconds()), (int) (r.durationSeconds() / 60), r.repeatId(), seriesSize,
                owner == null ? null : owner.username(), owner == null ? null : owner.fullName(),
                canEdit(caller, user, r));
    }

    private static Type type(String value) {
        try {
            return Type.valueOf(value == null ? "USER" : value.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw ApiException.invalid("INVALID_EVENT_TYPE", "The event type must be USER, COURSE or SITE.");
        }
    }

    private static String name(String value) {
        String name = value == null ? "" : value.strip();
        if (name.isEmpty()) {
            throw ApiException.invalid("NAME_REQUIRED", "You must supply a value here.");
        }
        if (name.length() > 255) {
            throw ApiException.invalid("NAME_TOO_LONG", "The name can have at most 255 characters.");
        }
        return name;
    }

    private static String text(String value, int max, String field) {
        String text = value == null ? "" : value.strip();
        if (text.length() > max) {
            throw ApiException.invalid("FIELD_TOO_LONG", "The " + field + " can have at most " + max + " characters.");
        }
        return text;
    }

    private static long duration(Integer minutes) {
        if (minutes == null || minutes == 0) {
            return 0;
        }
        if (minutes < 0 || minutes * 60L > EventRepository.MAX_DURATION_SECONDS) {
            throw ApiException.invalid("INVALID_DURATION", "The end must be after the start and within a year.");
        }
        return minutes * 60L;
    }

    private static ApiException notFound() {
        return ApiException.notFound("EVENT_NOT_FOUND", "There is no such event, or you may not see it.");
    }
}
