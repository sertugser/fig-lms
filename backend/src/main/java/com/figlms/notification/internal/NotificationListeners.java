package com.figlms.notification.internal;

import com.figlms.activity.api.ForumPostAdded;
import com.figlms.advising.api.AdvisorChanged;
import com.figlms.advising.api.ApprovalDecided;
import com.figlms.advising.api.ApprovalRequested;
import com.figlms.assignment.api.AssignmentCreated;
import com.figlms.assignment.api.AssignmentGraded;
import com.figlms.assignment.api.SubmissionSubmitted;
import com.figlms.calendar.api.CalendarEventAdded;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.AnnouncementPosted;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseSummary;
import com.figlms.course.api.UserEnrolled;
import com.figlms.grading.api.GradeUpdated;
import com.figlms.identity.api.Capability;
import com.figlms.identity.api.Role;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Who hears about what (REQ-NTF-02). Each listener runs inside the transaction of the change, so a notification
 * exists exactly when the change does.
 *
 * <ul>
 *   <li>New assignment, new announcement, new course event: everyone with an active enrolment in the course.</li>
 *   <li>Submission: the course's graders ({@code mod/assign:grade}).</li>
 *   <li>Assignment graded, gradebook grade set, manual enrolment: the student.</li>
 *   <li>Approval asked: the advisor; decided: the student.</li>
 *   <li>Advisor assigned or changed: the student and the new advisor.</li>
 *   <li>Forum reply: the earlier writers of the discussion; new discussion: the course's staff.</li>
 *   <li>Site event: every user.</li>
 * </ul>
 */
@Component
class NotificationListeners {

    private final NotificationService notifications;
    private final AccessControl access;
    private final CourseCatalog courses;
    private final UserDirectory users;

    NotificationListeners(NotificationService notifications, AccessControl access, CourseCatalog courses,
            UserDirectory users) {
        this.notifications = notifications;
        this.access = access;
        this.courses = courses;
        this.users = users;
    }

    @EventListener
    void on(AssignmentCreated e) {
        notifications.notify(enrolled(e.courseId()), NotificationType.ASSIGNMENT_CREATED, e.courseId(), e.createdBy(),
                params(e.courseId(), "name", e.name(), "due", e.dueDate() == null ? null : e.dueDate().toString()),
                "/assignments/" + e.assignmentId());
    }

    @EventListener
    void on(SubmissionSubmitted e) {
        List<Long> graders = staff(e.courseId()).stream()
                .filter(id -> users.findById(id).map(u -> access.has(u.username(), e.courseId(), Capability.ASSIGN_GRADE)).orElse(false))
                .toList();
        notifications.notify(graders, NotificationType.ASSIGNMENT_SUBMITTED, e.courseId(), e.studentId(),
                params(e.courseId(), "name", e.name(), "student", fullName(e.studentId())),
                "/assignments/" + e.assignmentId() + "/submissions/" + username(e.studentId()));
    }

    @EventListener
    void on(AssignmentGraded e) {
        notifications.notify(List.of(e.studentId()), NotificationType.ASSIGNMENT_GRADED, e.courseId(), e.graderId(),
                params(e.courseId(), "name", e.name(), "grade", e.grade(), "max", e.maxGrade()),
                "/assignments/" + e.assignmentId());
    }

    @EventListener
    void on(GradeUpdated e) {
        CourseSummary course = courses.findById(e.courseId()).orElse(null);
        notifications.notify(List.of(e.userId()), NotificationType.GRADE_UPDATED, e.courseId(), e.graderId(),
                params(e.courseId(), "name", e.itemName(), "grade", e.grade(), "max", e.gradeMax()),
                course == null ? null : "/courses/" + course.shortname() + "/grades");
    }

    @EventListener
    void on(AnnouncementPosted e) {
        CourseSummary course = courses.findById(e.courseId()).orElse(null);
        notifications.notify(enrolled(e.courseId()), NotificationType.ANNOUNCEMENT, e.courseId(), e.authorId(),
                params(e.courseId(), "subject", e.subject(), "author", fullName(e.authorId())),
                course == null ? null : "/courses/" + course.shortname());
    }

    @EventListener
    void on(UserEnrolled e) {
        CourseSummary course = courses.findById(e.courseId()).orElse(null);
        notifications.notify(List.of(e.userId()), NotificationType.ENROLLED, e.courseId(), e.enrolledBy(),
                params(e.courseId(), "role", e.role().name()), course == null ? null : "/courses/" + course.shortname());
    }

    @EventListener
    void on(ApprovalRequested e) {
        notifications.notify(List.of(e.advisorId()), NotificationType.APPROVAL_REQUESTED, e.courseId(), e.studentId(),
                params(e.courseId(), "student", fullName(e.studentId())), "/approvals");
    }

    @EventListener
    void on(ApprovalDecided e) {
        CourseSummary course = courses.findById(e.courseId()).orElse(null);
        notifications.notify(List.of(e.studentId()), NotificationType.APPROVAL_DECIDED, e.courseId(), e.decidedBy(),
                params(e.courseId(), "approved", e.approved(), "note", e.note(), "advisor", fullName(e.decidedBy())),
                e.approved() && course != null ? "/courses/" + course.shortname() : "/approvals");
    }

    @EventListener
    void on(AdvisorChanged e) {
        notifications.notify(List.of(e.studentId()), NotificationType.ADVISOR_CHANGED, null, e.changedBy(),
                params(null, "advisor", e.advisorId() == null ? null : fullName(e.advisorId()), "removed", e.advisorId() == null),
                "/profile");
        if (e.advisorId() != null) {
            notifications.notify(List.of(e.advisorId()), NotificationType.ADVISEE_ADDED, null, e.changedBy(),
                    params(null, "student", fullName(e.studentId())), "/profile");
        }
    }

    @EventListener
    void on(ForumPostAdded e) {
        List<Long> recipients = e.newDiscussion() ? staff(e.courseId()) : e.earlierPosters();
        notifications.notify(recipients, NotificationType.FORUM_POST, e.courseId(), e.authorId(),
                params(e.courseId(), "forum", e.forumName(), "subject", e.subject(), "author", fullName(e.authorId()),
                        "newDiscussion", e.newDiscussion()),
                "/discussions/" + e.discussionId());
    }

    @EventListener
    void on(CalendarEventAdded e) {
        List<Long> recipients = e.courseId() == null
                ? users.all().stream().map(UserAccount::id).toList()
                : enrolled(e.courseId());
        notifications.notify(recipients, NotificationType.CALENDAR_EVENT, e.courseId(), e.addedBy(),
                params(e.courseId(), "name", e.name(), "start", e.start().toString(), "repeats", e.repeats(),
                        "site", e.courseId() == null),
                "/calendar");
    }

    // ---- helpers

    /** Users with an active enrolment in the course, in any role. */
    private List<Long> enrolled(long courseId) {
        Set<Long> ids = new LinkedHashSet<>();
        for (Role role : Role.values()) {
            ids.addAll(access.usersWithRole(courseId, role, true));
        }
        return new ArrayList<>(ids);
    }

    /** Teachers, editing teachers and managers of the course. */
    private List<Long> staff(long courseId) {
        Set<Long> ids = new LinkedHashSet<>();
        for (Role role : Role.values()) {
            if (role.isStaff()) {
                ids.addAll(access.usersWithRole(courseId, role, true));
            }
        }
        return new ArrayList<>(ids);
    }

    private String fullName(long userId) {
        return users.findById(userId).map(UserAccount::fullName).orElse("?");
    }

    private String username(long userId) {
        return users.findById(userId).map(UserAccount::username).orElse("");
    }

    /** The values for the text, with the course's short and full name when there is a course. */
    private Map<String, Object> params(Long courseId, Object... pairs) {
        Map<String, Object> map = new HashMap<>();
        if (courseId != null) {
            courses.findById(courseId).ifPresent(c -> {
                map.put("course", c.shortname());
                map.put("courseName", c.fullname());
            });
        }
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            if (pairs[i + 1] != null) {
                map.put((String) pairs[i], pairs[i + 1]);
            }
        }
        return map;
    }
}
