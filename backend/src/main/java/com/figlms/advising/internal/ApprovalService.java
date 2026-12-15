package com.figlms.advising.internal;

import com.figlms.ApiException;
import com.figlms.advising.internal.CreditRepository.RequestRow;
import com.figlms.advising.internal.CreditRepository.Status;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseSummary;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.OptionalInt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Course credits and approval settings, and advisor approval requests (REQ-ADV-10, REQ-ADV-11). */
@Service
@Transactional
class ApprovalService {

    record CourseSettings(String course, Integer credits, boolean approvalRequired) {
    }

    record RequestView(long id, String student, String course, Status status, Instant requestedAt, Instant decidedAt,
            String decidedBy, String note) {
    }

    /** A user named in the advising relation: login name and full name. */
    record Person(String username, String firstname, String lastname) {
    }

    /** The caller's advisor (null if they have none) and the students the caller advises (empty if none). */
    record AdvisingView(Person advisor, List<Person> advisees) {
    }

    private final CreditRepository repository;
    private final CourseCatalog courses;
    private final UserDirectory users;
    private final AccessControl access;
    private final org.springframework.context.ApplicationEventPublisher events;
    private final Clock clock;

    ApprovalService(CreditRepository repository, CourseCatalog courses, UserDirectory users, AccessControl access,
            org.springframework.context.ApplicationEventPublisher events, Clock clock) {
        this.events = events;
        this.repository = repository;
        this.courses = courses;
        this.users = users;
        this.access = access;
        this.clock = clock;
    }

    // ---- course settings

    @Transactional(readOnly = true)
    CourseSettings settings(String shortname) {
        CourseSummary course = courses.require(shortname);
        OptionalInt credits = repository.credits(course.id());
        return new CourseSettings(course.shortname(), credits.isPresent() ? credits.getAsInt() : null,
                repository.approvalRequired(course.id()));
    }

    CourseSettings setCredits(String caller, String shortname, Integer credits) {
        CourseSummary course = courses.require(shortname);
        access.require(caller, course.id(), Capability.COURSE_UPDATE);
        if (credits == null || credits < 1 || credits > 60) {
            throw ApiException.invalid("INVALID_CREDITS", "Credits must be a whole number from 1 to 60.");
        }
        repository.setCredits(course.id(), credits);
        return settings(shortname);
    }

    CourseSettings setApprovalRequired(String caller, String shortname, boolean required) {
        CourseSummary course = courses.require(shortname);
        access.require(caller, course.id(), Capability.COURSE_UPDATE);
        repository.setApprovalRequired(course.id(), required);
        return settings(shortname);
    }

    // ---- requests

    RequestView request(String caller, String shortname) {
        UserAccount student = users.require(caller);
        CourseSummary course = courses.require(shortname);
        if (!repository.approvalRequired(course.id())) {
            throw ApiException.invalid("APPROVAL_NOT_REQUIRED", course.shortname() + " does not need approval; enrol directly.");
        }
        if (repository.advisorOf(student.id()).isEmpty()) {
            throw ApiException.conflict("NO_ADVISOR", "You have no advisor who could approve the request.");
        }
        repository.request(student.id(), course.id()).ifPresent(existing -> {
            if (existing.status() == Status.PENDING) {
                throw ApiException.conflict("ALREADY_REQUESTED", "Your request for " + course.shortname() + " is waiting for your advisor.");
            }
            if (existing.status() == Status.APPROVED) {
                throw ApiException.conflict("ALREADY_APPROVED", "Your request for " + course.shortname() + " is already approved.");
            }
        });
        long id = repository.openRequest(student.id(), course.id(), clock.instant()).orElseThrow(
                () -> ApiException.conflict("ALREADY_REQUESTED", "Your request for " + course.shortname() + " is already open."));
        events.publishEvent(new com.figlms.advising.api.ApprovalRequested(id, student.id(),
                repository.advisorOf(student.id()).orElseThrow(), course.id()));
        return view(repository.request(id).orElseThrow());
    }

    @Transactional(readOnly = true)
    AdvisingView advising(String caller) {
        UserAccount user = users.require(caller);
        Person advisor = repository.advisorOf(user.id()).flatMap(users::findById).map(ApprovalService::person)
                .orElse(null);
        List<Person> advisees = repository.studentsOf(user.id()).stream().map(users::findById)
                .flatMap(java.util.Optional::stream).map(ApprovalService::person).toList();
        return new AdvisingView(advisor, advisees);
    }

    private static Person person(UserAccount account) {
        return new Person(account.username(), account.firstname(), account.lastname());
    }

    @Transactional(readOnly = true)
    List<RequestView> visibleTo(String caller) {
        UserAccount user = users.require(caller);
        List<Long> students = new ArrayList<>(repository.studentsOf(user.id()));
        students.add(user.id());
        return repository.requestsOfStudents(students).stream().map(this::view).toList();
    }

    RequestView decide(String caller, long id, Boolean approved, String note) {
        UserAccount advisor = users.require(caller);
        RequestRow row = repository.request(id)
                .orElseThrow(() -> ApiException.notFound("REQUEST_NOT_FOUND", "There is no approval request " + id + "."));
        boolean isAdvisor = repository.advisorOf(row.studentId()).filter(a -> a == advisor.id()).isPresent();
        if (!isAdvisor && !advisor.siteAdmin()) {
            throw ApiException.forbidden("NOT_ADVISOR", "Only the student's advisor may decide on this request.");
        }
        if (approved == null) {
            throw ApiException.invalid("INVALID_REQUEST", "approved must be true or false");
        }
        if (row.status() != Status.PENDING) {
            throw ApiException.conflict("ALREADY_DECIDED", "This request was already " + row.status().name().toLowerCase() + ".");
        }
        if (note != null && note.length() > 1000) {
            throw ApiException.invalid("NOTE_TOO_LONG", "The note may have at most 1000 characters.");
        }
        if (!repository.decide(id, approved ? Status.APPROVED : Status.REJECTED, advisor.id(), note, clock.instant())) {
            throw ApiException.conflict("ALREADY_DECIDED", "This request was decided in the meantime.");
        }
        events.publishEvent(new com.figlms.advising.api.ApprovalDecided(id, row.studentId(), row.courseId(), approved,
                advisor.id(), note));
        return view(repository.request(id).orElseThrow());
    }

    private RequestView view(RequestRow row) {
        String student = users.findById(row.studentId()).map(UserAccount::username).orElse(null);
        String course = courses.findById(row.courseId()).map(CourseSummary::shortname).orElse(null);
        String decidedBy = row.decidedBy() == null ? null
                : users.findById(row.decidedBy()).map(UserAccount::username).orElse(null);
        return new RequestView(row.id(), student, course, row.status(), row.requestedAt(), row.decidedAt(), decidedBy,
                row.note());
    }
}
