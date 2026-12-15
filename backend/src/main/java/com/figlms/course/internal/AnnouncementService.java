package com.figlms.course.internal;

import com.figlms.ApiException;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseSummary;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Course announcements (REQ-CRS-11): Moodle's "Announcements" forum reduced to what it is used for. Staff with
 * {@code mod/forum:addnews} post; everyone who may enter the course reads; nobody replies.
 */
@Service
@Transactional
class AnnouncementService {

    record AnnouncementView(long id, String course, String courseName, String subject, String message, String author,
            Instant postedAt) {
    }

    static final int MAX_SUBJECT = 255;
    static final int MAX_MESSAGE = 10_000;
    /** The most announcements one call returns: a course page and the dashboard only show the latest. */
    static final int MAX_LIMIT = 50;

    private final AnnouncementRepository repository;
    private final CourseService courses;
    private final AccessControl access;
    private final UserDirectory users;
    private final Clock clock;
    private final org.springframework.context.ApplicationEventPublisher events;

    AnnouncementService(AnnouncementRepository repository, CourseService courses, AccessControl access,
            UserDirectory users, org.springframework.context.ApplicationEventPublisher events, Clock clock) {
        this.events = events;
        this.repository = repository;
        this.courses = courses;
        this.access = access;
        this.users = users;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    List<AnnouncementView> inCourse(String caller, String shortname, int limit) {
        CourseSummary course = courses.require(shortname);
        access.requireCourseAccess(caller, course.id());
        return views(List.of(course), limit);
    }

    /** The latest announcements of the courses the caller is actively enrolled in (the dashboard's feed). */
    @Transactional(readOnly = true)
    List<AnnouncementView> inMyCourses(String caller, int limit) {
        return views(courses.myCourses(caller), limit);
    }

    AnnouncementView post(String caller, String shortname, String subject, String message) {
        CourseSummary course = courses.require(shortname);
        access.require(caller, course.id(), Capability.FORUM_ADD_NEWS);
        String cleanSubject = required(subject, MAX_SUBJECT, "INVALID_SUBJECT", "subject");
        String cleanMessage = required(message, MAX_MESSAGE, "INVALID_MESSAGE", "message");
        UserAccount author = users.require(caller);
        Instant now = clock.instant();
        long id = repository.insert(course.id(), author.id(), cleanSubject, cleanMessage, now);
        events.publishEvent(new com.figlms.course.api.AnnouncementPosted(id, course.id(), cleanSubject, author.id()));
        return new AnnouncementView(id, course.shortname(), course.fullname(), cleanSubject, cleanMessage,
                author.fullName(), now);
    }

    private List<AnnouncementView> views(List<CourseSummary> in, int limit) {
        Map<Long, CourseSummary> byId = in.stream().collect(Collectors.toMap(CourseSummary::id, Function.identity()));
        int capped = Math.max(1, Math.min(limit, MAX_LIMIT));
        return repository.inCourses(byId.keySet(), capped).stream()
                .map(r -> {
                    CourseSummary c = byId.get(r.courseId());
                    String author = users.findById(r.authorId()).map(UserAccount::fullName).orElse("");
                    return new AnnouncementView(r.id(), c.shortname(), c.fullname(), r.subject(), r.message(), author,
                            r.postedAt());
                })
                .toList();
    }

    private static String required(String value, int max, String code, String field) {
        String trimmed = value == null ? "" : value.strip();
        if (trimmed.isEmpty()) {
            throw ApiException.invalid(code, "The " + field + " must not be empty.");
        }
        if (trimmed.length() > max) {
            throw ApiException.invalid(code, "The " + field + " may have at most " + max + " characters.");
        }
        return trimmed;
    }
}
