package com.figlms.planning.internal;

import com.figlms.advising.api.CompletionService;
import com.figlms.course.api.AccessControl;
import com.figlms.course.api.CourseCatalog;
import com.figlms.course.api.CourseSummary;
import com.figlms.grading.api.GradebookService;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The whole curriculum seen from one student (REQ-PLN-11): every course with its state, the term the student took it
 * in and the course total, so the plan page can show the past next to the plan.
 */
@Service
class StudentCurriculum {

    enum State { COMPLETED, IN_PROGRESS, NOT_TAKEN }

    /**
     * @param term  the term of the course when the student completed or is taking it, else {@code null}
     * @param grade the course total when the course shows grades and has one, else {@code null}
     */
    record CourseView(String code, String title, int credits, String offered, int difficulty, List<String> prerequisites,
            State state, String term, Double grade) {
    }

    record CurriculumView(String student, int totalCredits, int completedCredits, int inProgressCredits,
            List<CourseView> courses) {
    }

    private final PlanningRepository repository;
    private final UserDirectory users;
    private final StudyPlanner planner;
    private final CompletionService completion;
    private final CourseCatalog catalog;
    private final AccessControl access;
    private final GradebookService gradebook;

    StudentCurriculum(PlanningRepository repository, UserDirectory users, StudyPlanner planner,
            CompletionService completion, CourseCatalog catalog, AccessControl access, GradebookService gradebook) {
        this.repository = repository;
        this.users = users;
        this.planner = planner;
        this.completion = completion;
        this.catalog = catalog;
        this.access = access;
        this.gradebook = gradebook;
    }

    @Transactional(readOnly = true)
    CurriculumView of(String caller, String username) {
        UserAccount student = users.require(username);
        planner.requireMayRead(caller, student);
        List<CourseView> courses = repository.curriculum().stream().map(c -> view(c, student.id())).toList();
        return new CurriculumView(student.username(), sum(courses, null), sum(courses, State.COMPLETED),
                sum(courses, State.IN_PROGRESS), courses);
    }

    private CourseView view(CurriculumCourse c, long userId) {
        Optional<CourseSummary> course = Optional.ofNullable(c.courseId()).flatMap(catalog::findById);
        State state = course.map(s -> state(s.id(), userId)).orElse(State.NOT_TAKEN);
        String term = null;
        Double grade = null;
        if (state != State.NOT_TAKEN) {
            CourseSummary s = course.get();
            term = Term.containing(s.startdate()).label();
            grade = s.showGrades() ? gradebook.courseTotal(s.id(), userId).orElse(null) : null;
        }
        return new CourseView(c.code(), c.title(), c.credits(), c.offered(), c.difficulty(),
                c.prerequisites().stream().sorted().toList(), state, term, grade);
    }

    private State state(long courseId, long userId) {
        if (completion.isCourseComplete(courseId, userId)) {
            return State.COMPLETED;
        }
        return access.isEnrolled(userId, courseId, true) ? State.IN_PROGRESS : State.NOT_TAKEN;
    }

    private static int sum(List<CourseView> courses, State state) {
        return courses.stream().filter(c -> state == null || c.state() == state).mapToInt(CourseView::credits).sum();
    }
}
