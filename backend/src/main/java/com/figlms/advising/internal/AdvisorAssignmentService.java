package com.figlms.advising.internal;

import com.figlms.ApiException;
import com.figlms.advising.internal.CreditRepository.AdvisorRow;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The site administrator assigns, changes and removes advisors (REQ-ADV-12). Moodle has no advisors; the relation
 * decides who may approve a student's enrolment request (REQ-ADV-10).
 *
 * <p>Rules: one advisor per student; nobody advises themselves; advisors and advised students are two separate groups,
 * so a user who has an advisor cannot advise others and an advisor cannot get an advisor; a suspended account cannot
 * become an advisor; the site administrator is never advised. A change keeps the student's pending approval requests:
 * from then on the new advisor sees and decides them.
 */
@Service
@Transactional
class AdvisorAssignmentService {

    /** Most students one call may change. */
    static final int MAX_STUDENTS = 500;

    /** A user as the administrator's screen shows them, with their advisor and how many students they advise. */
    record Assignee(String username, String firstname, String lastname, boolean suspended,
            ApprovalService.Person advisor, Instant assignedAt, String assignedBy, int adviseeCount) {
    }

    record AssignmentChange(String advisor, List<String> students) {
    }

    private final CreditRepository repository;
    private final UserDirectory users;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    AdvisorAssignmentService(CreditRepository repository, UserDirectory users, ApplicationEventPublisher events,
            Clock clock) {
        this.repository = repository;
        this.users = users;
        this.events = events;
        this.clock = clock;
    }

    /** Every account except site administrators, by username, with its advisor. */
    @Transactional(readOnly = true)
    List<Assignee> overview(String caller) {
        requireSiteAdmin(caller);
        return assignees(null);
    }

    /**
     * Gives every listed student the advisor, or removes their advisor when {@code advisor} is null. All or nothing:
     * one refused student refuses the whole call.
     *
     * @return the changed students, as {@link #overview} shows them
     */
    List<Assignee> assign(String caller, AssignmentChange change) {
        UserAccount admin = requireSiteAdmin(caller);
        if (change == null || change.students() == null || change.students().isEmpty()) {
            throw ApiException.invalid("NO_STUDENTS", "Choose at least one student.");
        }
        Set<String> names = new LinkedHashSet<>(change.students());
        if (names.size() > MAX_STUDENTS) {
            throw ApiException.invalid("TOO_MANY_STUDENTS", "At most " + MAX_STUDENTS + " students can be changed at once.");
        }
        List<UserAccount> students = names.stream().map(users::require).toList();
        UserAccount advisor = change.advisor() == null || change.advisor().isBlank() ? null : users.require(change.advisor());
        checkStudents(students);
        if (advisor != null) {
            checkAdvisor(advisor, names, students);
        }
        Instant now = clock.instant();
        for (UserAccount student : students) {
            apply(student, advisor, admin, now);
        }
        return assignees(students.stream().map(UserAccount::id).collect(Collectors.toSet()));
    }

    private static void checkStudents(List<UserAccount> students) {
        if (students.stream().anyMatch(UserAccount::siteAdmin)) {
            throw ApiException.invalid("CANNOT_ADVISE_ADMIN", "The site administrator cannot have an advisor.");
        }
    }

    private void checkAdvisor(UserAccount advisor, Set<String> names, List<UserAccount> students) {
        if (advisor.suspended()) {
            throw ApiException.invalid("ADVISOR_SUSPENDED", advisor.username() + " is suspended and cannot advise students.");
        }
        if (names.contains(advisor.username())) {
            throw ApiException.invalid("ADVISOR_IS_STUDENT", "A user cannot be their own advisor.");
        }
        if (repository.advisorOf(advisor.id()).isPresent()) {
            throw ApiException.conflict("ADVISOR_HAS_ADVISOR",
                    advisor.username() + " has an advisor, so they are a student and cannot advise others.");
        }
        for (UserAccount student : students) {
            if (!repository.studentsOf(student.id()).isEmpty()) {
                throw ApiException.conflict("STUDENT_IS_ADVISOR",
                        student.username() + " advises other students and cannot have an advisor.");
            }
        }
    }

    /** Gives the student the advisor (null removes); nothing happens when it is already theirs. */
    private void apply(UserAccount student, UserAccount advisor, UserAccount admin, Instant now) {
        Long before = repository.advisorOf(student.id()).orElse(null);
        Long after = advisor == null ? null : advisor.id();
        if (java.util.Objects.equals(before, after)) {
            return;
        }
        if (advisor == null) {
            repository.removeAdvisor(student.id());
        } else {
            repository.setAdvisor(student.id(), advisor.id(), now, admin.id());
        }
        events.publishEvent(new com.figlms.advising.api.AdvisorChanged(student.id(), before, after, admin.id(), now));
    }

    private List<Assignee> assignees(Set<Long> only) {
        List<UserAccount> all = users.all();
        Map<Long, UserAccount> byId = all.stream().collect(Collectors.toMap(UserAccount::id, Function.identity()));
        Map<Long, AdvisorRow> rows = repository.advisorRows().stream()
                .collect(Collectors.toMap(AdvisorRow::studentId, Function.identity()));
        Map<Long, Long> counts = rows.values().stream().collect(Collectors.groupingBy(AdvisorRow::advisorId, Collectors.counting()));
        List<Assignee> result = new ArrayList<>();
        for (UserAccount user : all) {
            if (user.siteAdmin() || (only != null && !only.contains(user.id()))) {
                continue;
            }
            AdvisorRow row = rows.get(user.id());
            UserAccount advisor = row == null ? null : byId.get(row.advisorId());
            UserAccount by = row == null || row.assignedBy() == null ? null : byId.get(row.assignedBy());
            result.add(new Assignee(user.username(), user.firstname(), user.lastname(), user.suspended(),
                    advisor == null ? null : new ApprovalService.Person(advisor.username(), advisor.firstname(), advisor.lastname()),
                    row == null ? null : row.assignedAt(), by == null ? null : by.username(),
                    counts.getOrDefault(user.id(), 0L).intValue()));
        }
        return result;
    }

    private UserAccount requireSiteAdmin(String caller) {
        UserAccount user = users.require(caller);
        if (!user.siteAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only the site administrator may assign advisors.");
        }
        return user;
    }
}
