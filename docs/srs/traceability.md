# Traceability matrix

Every requirement from [SRS.md](SRS.md) with the issue that defines it, the code that implements it and the test that verifies it. Update your rows in the same PR that adds the code or the test.

- **Issue:** the analysis issue that wrote the requirement, then the implementation issue (if any).
- **Code:** package or class in `backend/src/main/java/com/figlms/`.
- **Test:** test class (backend) or golden master test (`tests/golden-master/`). For preserved rules, the module's `verify_rules.php` shows the Moodle side.
- An empty cell means: not done yet.

Status on 2026-11-28: 61 requirements. Identity, course, advising, assignment, grading and files are implemented (core modules PR); advisor approval, the credit limit and the study planner are implemented (study planner PR).

Golden master on 2026-11-28, and for REQ-CRS-12..15 on 2026-12-07: each of the 48 preserved rules has four scenarios (normal, boundary, invalid, unauthorized) in `tests/golden-master/src/test/java/com/figlms/goldenmaster/rules/<Module>RulesGoldenMasterTest`, all 192 with the same result as Moodle 5.3.1; the two bug fixes (REQ-CRS-10, REQ-ASG-08) are checked by `BugFixGoldenMasterTest`. One command: `tests/golden-master/run-all.sh` ([README](../../tests/golden-master/README.md#5-every-preserved-rule-and-the-two-bug-fixes)).

## Identity & access

| Requirement | Type | Issue | Code | Test |
|---|---|---|---|---|
| REQ-IDN-01 | preserved | #7 | `identity.internal.DatabaseUserDetailsService`, `AccountController`; UI `pages/Users.tsx` (list, add, suspend; `GET /api/identity/users`) | `IdentityTest`, `e2e/new-screens.spec.ts` |
| REQ-IDN-02 | preserved | #7 | `identity.api.Role`, `course.internal.EnrolmentService` | `CourseEnrolmentTest` |
| REQ-IDN-03 | preserved | #7 | `course.api.AccessControl` (`DefaultAccessControl.requireCourseAccess`) | `CourseEnrolmentTest`, `AssignmentFlowTest` |
| REQ-IDN-04 | preserved | #7 | `identity.api.Capability`, `course.api.AccessControl` | `AssignmentFlowTest`, `GradebookTest`, `AvailabilityAndCompletionTest` |
| REQ-IDN-05 | preserved | #7 | `course.internal.EnrolmentService.enrolManually` | `CourseEnrolmentTest` |
| REQ-IDN-06 | preserved | #7 | `identity.internal.LoginThrottle` | `IdentityTest` |
| REQ-IDN-07 | preserved | #7 | `identity.internal.PasswordPolicy`, `SecurityConfig` (session timeout); UI `pages/Users.tsx` (password rules shown when adding a user) | `IdentityTest` |

## Courses & enrolment

| Requirement | Type | Issue | Code | Test |
|---|---|---|---|---|
| REQ-CRS-01 | preserved | #9 | `course.internal.CourseService`; UI `pages/NewCourse.tsx` | `CourseEnrolmentTest`, `e2e/new-screens.spec.ts` |
| REQ-CRS-02 | preserved | #9 | `course.internal.CourseService.validateDates`, `defaults` | `CourseEnrolmentTest` |
| REQ-CRS-03 | preserved | #9 | `course.internal.CourseService.create` (default enrolment methods, creator enrolled) | `CourseEnrolmentTest` |
| REQ-CRS-04 | preserved | #9 | `course.internal.CategoryService`; UI `pages/ManageCategories.tsx` (add, move, delete) | `BrowseOwnCoursesTest` (listing; moving and deleting categories have no test yet), `e2e/new-screens.spec.ts` |
| REQ-CRS-05 | preserved | #9 | `course.internal.EnrolmentService.enrolManually`; UI `pages/Participants.tsx` (enrol, suspend, reactivate) | `CourseEnrolmentTest`, `e2e/new-screens.spec.ts` |
| REQ-CRS-06 | preserved | #9 | `course.internal.CourseRepository.EnrolmentRow.isActive`, `DefaultAccessControl` | `CourseEnrolmentTest` |
| REQ-CRS-07 | preserved | #9 | `course.internal.EnrolmentService` (`assignableRoles`), `identity.api.Role.assignableRoles`; UI `pages/Participants.tsx` (role choice, teacher assignment) | `CourseEnrolmentTest`, `e2e/new-screens.spec.ts` |
| REQ-CRS-08 | preserved | #9 | `course.internal.EnrolmentService.enrolSelf`; UI `pages/CourseSettings.tsx` (settings, `GET …/self-enrolment`) | `CourseEnrolmentTest` |
| REQ-CRS-09 | new | #9 | V4 migration (unique constraints, period check), `EnrolmentService` | `CourseEnrolmentTest` |
| REQ-CRS-10 | bug fix (MDL-85503) | #9 | `course.internal.CategoryService.view` (`fig.course.browse-all-courses`) | `BrowseOwnCoursesTest` |
| REQ-CRS-11 | new | | `course.internal.AnnouncementService`, `AnnouncementController`, V11 migration; UI `frontend/src/components/announcements.tsx` | `AnnouncementTest`, `e2e/new-screens.spec.ts` |
| REQ-CRS-12 | preserved | | `course.internal.CourseSettingsService`, `CourseStructureController` (`PUT /courses/{c}`), V12 migration; `advising.internal.CompletionTracker`, `DefaultPrerequisiteService` (tracking off); UI `components/course-form.tsx`, `pages/NewCourse.tsx`, `pages/CourseSettings.tsx`, `course-language.tsx` | `CourseSettingsTest`, `course-form.test.ts`, `course-language.test.ts`, `e2e/new-screens.spec.ts` |
| REQ-CRS-13 | preserved | | `course.internal.SectionService`, `DefaultCourseStructure`, `course.api.CourseStructure`; `assignment.internal.AssignmentService` (placing, hidden sections); UI `components/course-sections.tsx`, `section-view.ts` | `CourseSettingsTest`, `section-view.test.ts`, `e2e/new-screens.spec.ts` |
| REQ-CRS-14 | preserved | | `course.internal.GroupService`, `EnrolmentService.participants`; `assignment.internal.AssignmentGrading.table`, `grading.internal.GradeReports.graderReport`; UI `pages/Groups.tsx`, `components/group-filter.tsx` | `CourseSettingsTest`, `e2e/new-screens.spec.ts` |
| REQ-CRS-15 | preserved | | `course.internal.CourseSettingsService` (role names, tags), `CourseService.details`, `CategoryService.view`; UI `admin-view.ts` `roleLabel`, `pages/Categories.tsx` | `CourseSettingsTest`, `e2e/new-screens.spec.ts` |

## Advising

| Requirement | Type | Issue | Code | Test |
|---|---|---|---|---|
| REQ-ADV-01 | preserved | #4 | `advising.internal.AvailabilityEvaluator` | `AvailabilityAndCompletionTest` |
| REQ-ADV-02 | preserved | #4 | `advising.internal.AvailabilityEvaluator`, `CompletionTracker` | `AvailabilityAndCompletionTest` |
| REQ-ADV-03 | preserved | #4 | `advising.internal.AvailabilityEvaluator` | `AvailabilityAndCompletionTest` |
| REQ-ADV-04 | preserved | #4 | `advising.internal.AvailabilityEvaluator` | `AvailabilityAndCompletionTest` |
| REQ-ADV-05 | preserved | #4 | `advising.internal.CompletionTracker`, `AdvisingController`; UI `components/completion.tsx` (criteria in course settings, own progress, self completion), `pages/CompletionReport.tsx`; `GET …/completion-settings` | `AvailabilityAndCompletionTest`, `AssignmentFlowTest`, `e2e/new-screens.spec.ts` |
| REQ-ADV-06 | preserved | #4 | `advising.internal.AvailabilityEvaluator` (information text, hiding), `assignment.internal.AssignmentService.list` | `AvailabilityAndCompletionTest`, `AssignmentFlowTest` |
| REQ-ADV-07 | preserved | #4 | `advising.internal.AvailabilityEvaluator` (`moodle/course:ignoreavailabilityrestrictions`) | `AvailabilityAndCompletionTest`, `AssignmentFlowTest` |
| REQ-ADV-08 | preserved | #4 | `advising.internal.CompletionTracker` (course criterion); the new enrolment check is `PrerequisiteEnrolmentRule` (REQ-ADV-09) | `AvailabilityAndCompletionTest`, `CourseEnrolmentTest` |
| REQ-ADV-09 | new | #4, #6 | `advising.api.PrerequisiteService`, `advising.internal.PrerequisiteController`; UI `pages/CourseSettings.tsx` (prerequisites); `components/prerequisite-info.tsx` (before enrolling) | `PrerequisiteServiceTest`, `PrerequisiteControllerTest`, `AssignmentFlowTest`; golden master `PrerequisiteGoldenMasterTest` (#13), `e2e/new-screens.spec.ts` |
| REQ-ADV-10 | new | | `advising.internal.ApprovalService`, `ApprovalController`, `ApprovalEnrolmentRule`; UI `frontend/src/pages/Approvals.tsx`, the approval step on `pages/Course.tsx` | `ApprovalAndCreditTest`, `e2e/new-screens.spec.ts` |
| REQ-ADV-11 | new | | `advising.api.CreditPolicy`, `advising.internal.CreditLimitEnrolmentRule`; UI `pages/CourseSettings.tsx` (credits) | `ApprovalAndCreditTest`, `StudyPlannerCreditLimitTest`, `e2e/new-screens.spec.ts` |
| REQ-ADV-12 | new | | `advising.internal.AdvisorAssignmentService`, `AdvisorAssignmentController`, `advising.api.AdvisorChanged`; UI `frontend/src/pages/AdvisorAssignments.tsx`, `advisor-view.ts` | `AdvisorAssignmentTest`, `advisor-view.test.ts` |

## Assignments

| Requirement | Type | Issue | Code | Test |
|---|---|---|---|---|
| REQ-ASG-01 | preserved | #10 | `assignment.internal.Window`, `AssignmentService` (date validation, overrides, extensions); UI `pages/NewAssignment.tsx` (`EditAssignment`), `components/student-settings.tsx` (own dates, extension) | `WindowTest`, `AssignmentFlowTest`, `e2e/new-screens.spec.ts` |
| REQ-ASG-02 | preserved | #10 | `assignment.internal.Window.isLate` | `WindowTest`, `AssignmentFlowTest` |
| REQ-ASG-03 | preserved | #10 | `assignment.internal.SubmissionService.editRefusal`; UI `components/student-settings.tsx` (lock) | `AssignmentFlowTest`, `e2e/new-screens.spec.ts` |
| REQ-ASG-04 | preserved | #10 | `assignment.internal.SubmissionService.save`, `submit` | `AssignmentFlowTest` |
| REQ-ASG-05 | preserved | #10 | `assignment.internal.SubmissionService.save`, `files.api.FileStore` | `AssignmentFlowTest` |
| REQ-ASG-06 | preserved | #10 | `assignment.internal.AssignmentGrading.addAttempt`, `grade`; UI `components/student-settings.tsx` (allow another attempt) | `AssignmentFlowTest` |
| REQ-ASG-07 | preserved | #10 | `assignment.internal.AssignmentGrading.reopenIfRequired` | `AssignmentFlowTest` |
| REQ-ASG-08 | bug fix (MDL-87490) | #10 | `assignment.internal.AssignmentGrading.revertToDraft` | `AssignmentFlowTest.bugfix_revertToDraftKeepsTheSameAttemptAndItsFile` |

## Grading

| Requirement | Type | Issue | Code | Test |
|---|---|---|---|---|
| REQ-GRD-01 | preserved | #14 | `grading.internal.GradeCalculator`, `Aggregation`; UI `pages/Gradebook.tsx` (category totals) | `GradeCalculatorTest`, `e2e/new-screens.spec.ts` |
| REQ-GRD-02 | preserved | #14 | `grading.internal.GradeCalculator`; UI `pages/Gradebook.tsx` (weights) | `GradeCalculatorTest`, `e2e/new-screens.spec.ts` |
| REQ-GRD-03 | preserved | #14 | `grading.internal.GradeCalculator` | `GradeCalculatorTest` |
| REQ-GRD-04 | preserved | #14 | `grading.internal.GradeCalculator`, `GradeReports.updateCategory`; UI `pages/Gradebook.tsx` (drop lowest, keep highest) | `GradeCalculatorTest`, `GradebookTest` |
| REQ-GRD-05 | preserved | #14 | `grading.internal.Gradebook.bounded` | `GradebookTest` |
| REQ-GRD-06 | preserved | #14 | `grading.internal.GradeReports.userReport` | `GradebookTest` |
| REQ-GRD-07 | preserved | #14 | `grading.internal.GradeReports.userReport`; UI `pages/Gradebook.tsx` (hide a grade or an item) | `GradebookTest` |
| REQ-GRD-08 | preserved | #14 | `grading.internal.GradeReports`; UI `pages/Gradebook.tsx` (manual items, one student's grade, `GET …/items`) | `GradebookTest`, `e2e/new-screens.spec.ts` |

## Files

| Requirement | Type | Issue | Code | Test |
|---|---|---|---|---|
| REQ-FIL-01 | preserved | | `files.internal.ContentStore` | `FileStoreTest` |
| REQ-FIL-02 | preserved | | `files.internal.DefaultFileStore.store`, V7 unique constraint | `FileStoreTest` |
| REQ-FIL-03 | preserved | | `files.internal.DefaultFileStore.delete` | `FileStoreTest` |
| REQ-FIL-04 | preserved | | `files.api.FileNames.clean` | `FileNamesTest`, `AssignmentFlowTest` |
| REQ-FIL-05 | preserved | | `files.internal.FileController`, `files.api.FileAccessPolicy`, `assignment.internal.SubmissionFilePolicy` | `AssignmentFlowTest` |
| REQ-FIL-06 | preserved | | `files.internal.DefaultFileStore.maxUploadBytes` | `FileStoreTest`, `AssignmentFlowTest` |
| REQ-FIL-07 | new | | `files.internal.ContentStore` | `FileStoreTest` |
| REQ-FIL-08 | new | | `files.internal.PrivateFileService`, `PrivateFileController`, `PrivateFilePolicy`, `files.api.PrivateFiles`, `activity.internal.ActivityService.addPrivateFiles`; UI `pages/PrivateFiles.tsx`, `components/private-file-picker.tsx` | `PrivateFilesTest`, `private-files-view.test.ts` |
| REQ-CAL-01 | new | | `calendar.internal.CalendarService`, `CalendarController`, `EventRepository`, `identity.api.Capability.CALENDAR_MANAGE_OWN`; UI `pages/Calendar.tsx`, `components/event-dialog.tsx`, `calendar-view.ts` | `CalendarEventsTest`, `calendar-view.test.ts` |
| REQ-CAL-02 | new | | `calendar.internal.CalendarService`, `identity.api.Capability.CALENDAR_MANAGE_ENTRIES`, `course.api.CourseCatalog.all` | `CalendarEventsTest` |
| REQ-CAL-03 | new | | `calendar.internal.CalendarService` (repeats, series), `calendar.api.CalendarEventAdded` | `CalendarEventsTest`, `calendar-view.test.ts` |
| REQ-NTF-01 | new | | `notification.internal.NotificationService`, `NotificationController`, `NotificationRepository`; UI `components/notification-bell.tsx`, `pages/Notifications.tsx`, `notification-view.ts` | `NotificationsTest`, `notification-view.test.ts` |
| REQ-NTF-02 | new | | `notification.internal.NotificationListeners`; events `assignment.api.*`, `course.api.AnnouncementPosted`, `course.api.UserEnrolled`, `grading.api.GradeUpdated`, `advising.api.Approval*`, `advising.api.AdvisorChanged`, `activity.api.ForumPostAdded`, `calendar.api.CalendarEventAdded` | `NotificationsTest` |
| REQ-NTF-03 | new | | `notification.internal.NotificationService` (preferences); UI `pages/Notifications.tsx` | `NotificationsTest` |
| REQ-ACT-01 | new | | `activity.internal.ActivityService`, `ActivityController`, `identity.api.Capability.VIEW_HIDDEN_ACTIVITIES`; UI `components/activity-chooser.tsx`, `components/course-sections.tsx`, `pages/ActivityForm.tsx`, `pages/ActivityPage.tsx` | `ActivityFlowTest`, `activity-view.test.ts` |
| REQ-ACT-02 | new | | `activity.internal.QuizService`, `QuizGrader`, `grading.api.GradebookService.deleteActivityItem`; UI `components/quiz-editor.tsx`, `pages/QuizAttempt.tsx` | `ActivityFlowTest`, `activity-view.test.ts` |
| REQ-ACT-03 | new | | `activity.internal.ForumService`; UI `pages/ActivityPage.tsx` (forum), `pages/Discussion.tsx` | `ActivityFlowTest`, `activity-view.test.ts` |
| REQ-ACT-04 | new | | `activity.internal.ActivityService` (files), `ActivityFilePolicy` | `ActivityFlowTest` |
| REQ-ACT-05 | new | | `activity.internal.ActivityService.validUrl` | `ActivityFlowTest` |

## Study planner

| Requirement | Type | Issue | Code | Test |
|---|---|---|---|---|
| REQ-PLN-01 | new | | `planning.internal.StudyPlanner.plan`, `PlanningController` | `StudyPlannerTest` |
| REQ-PLN-02 | new | | `planning.internal.StudyPlanConstraints.prerequisitesFirst` | `StudyPlannerTest` |
| REQ-PLN-03 | new | | `planning.internal.StudyPlanConstraints.termCreditLimit`, `advising.api.CreditPolicy` | `StudyPlannerTest`, `StudyPlannerCreditLimitTest` |
| REQ-PLN-04 | new | | `planning.internal.StudyPlanConstraints.offeredTerm`, `Term.firstAfter` | `StudyPlannerTest` |
| REQ-PLN-05 | new | | `planning.internal.StudyPlanConstraints.everyCoursePlanned`, `StudyPlanner.explain` | `StudyPlannerTest`, `StudyPlannerCreditLimitTest` |
| REQ-PLN-06 | new | | `planning.internal.StudyPlanConstraints.preferredCredits`, `StudyPlanner.setPreferences` | `StudyPlannerTest` |
| REQ-PLN-07 | new | | `planning.internal.StudyPlanConstraints.spreadHardCourses` | `StudyPlannerTest` |
| REQ-PLN-08 | new | | `planning.internal.StudyPlanConstraints.finishEarly` | `StudyPlannerTest` |
| REQ-PLN-09 | new | | `planning.internal.StudyPlanner` (solver configuration) | `StudyPlannerTest` |
| REQ-PLN-10 | new | | `planning.internal.StudyPlanner.requireMayRead`, `advising.api.AdvisorDirectory` | `StudyPlannerTest` |
| REQ-PLN-11 | new | | `planning.internal.StudentCurriculum`, `PlanningController`, `Term.containing`; UI `frontend/src/pages/Plan.tsx`, `plan-view.ts` | `StudentCurriculumTest`, `plan-view.test.ts`, `e2e/new-screens.spec.ts` |

## Non-functional

| Requirement | Type | Issue | Code | Test |
|---|---|---|---|---|
| REQ-NFR-01 Maintainability | NFR | #18, #26 | | `docs/kpi/maintainability/measure.py` on the new code |
| REQ-NFR-02 Security | NFR | #17 | | SEC checks of `docs/kpi/security.md` on the new system |
| REQ-NFR-03 Performance | NFR | #15 | | k6 script `docs/kpi/performance/moodle-perf.js` on the new system |
| REQ-NFR-04 Usability | NFR | #16 | | Playwright click counts (`tests/e2e/`) |
| REQ-NFR-05 Modularity | NFR | #5 | all modules | `ModularityTest` |
