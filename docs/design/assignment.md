# Design notes: Assignments

Implementation decisions, data model and background for the `assignment` module. The requirements themselves are in [the SRS module file](../srs/modules/assignment.md); this file explains how the new system meets them and may change without changing a requirement.

## Decisions in the new system

These choices were made in the first implementation (`com.figlms.assignment`) and are open for review by the module owner.

- **Individual submissions only.** Team submissions, group overrides and the group membership gate of REQ-ASG-03 are not implemented; user overrides of the three dates are.
- **Defaults are Moodle 5.3.1's site defaults:** attempts reopen *until pass*, one attempt (`maxattempts` 1), drafts and the submission statement off, file submissions on with 20 files, statement text "This submission is my own work, except where I have acknowledged the use of the works of other people."
- **Extension and lateness (REQ-ASG-01/02).** An extension moves the end of the window only when a cut-off date exists, as in `submissions_open()`. Lateness is measured against the due date or a later extension.
- **Grading creates attempt 0 (REQ-ASG-06).** Grading a student without a submission creates attempt 0 with status `NEW`, as Moodle's grading form does; the direct "allow another attempt" action still needs an existing submission and answers 409 `NO_SUBMISSION`.
- **REQ-ASG-08 fix.** Revert to draft only sets the latest attempt back to `DRAFT`; it does not run the grade update that opens a new attempt in Moodle. Grading afterwards still follows REQ-ASG-07.
- **Completion.** An assignment counts as complete on submission (`SUBMIT`) or on grading (`GRADE`: complete-and-passed or complete-and-failed when there is a grade to pass). The state goes to the advising module at once, so course completion has no cron lag.
- **Errors** use the common body `{"error": CODE, "message": text}` with Moodle's wording where it exists, for example `SUBMISSION_EMPTY` "Nothing was submitted", `STATEMENT_REQUIRED`, `SUBMISSIONS_CLOSED`, `SUBMISSION_LOCKED`, `GRADE_LOCKED`, `MAX_ATTEMPTS_REACHED`.

## Data model

Relationships marked logical are application references. The XML declares the keys identified as foreign keys below.

| Table | Purpose | Primary key | Key columns and relationships |
| --- | --- | --- | --- |
| `assign` | Activity settings | `id` | `course` logically references `course.id` and is indexed. `name`, `allowsubmissionsfromdate`, `duedate`, `cutoffdate`, `submissiondrafts`, `requiresubmissionstatement`, `grade`, `teamsubmission`, `attemptreopenmethod`, `maxattempts`. [Schema][assignschema] |
| `assign_submission` | Attempt metadata | `id` | Foreign key `assignment → assign.id`. `userid` and `groupid` logically reference `user.id` and `groups.id` where applicable. Other fields include `status`, `attemptnumber`, `latest`, `timecreated`, `timemodified`, and `timestarted`. Unique index on `assignment, userid, groupid, attemptnumber`. File contents are stored through the file plugin. [Schema][submissionschema] |
| `assign_grades` | Per-user, per-attempt grade | `id` | Foreign key `assignment → assign.id`. `userid` and `grader` logically identify users. `grade`, `penalty`, `timecreated`, `timemodified`, `attemptnumber`. Unique index on `assignment, userid, attemptnumber`. Individual attempts correlate by those three fields. [Schema][gradeschema] |
| `assign_user_flags` | Per-user assignment flags | `id` | Foreign keys `userid → user.id` and `assignment → assign.id`. `locked`, `mailed`, `extensionduedate`, `workflowstate`. [Schema][flagsschema] |

[assignschema]: https://github.com/moodle/moodle/blob/cfe123f26fc7071981fe949cb16cd5a08a8234f1/public/mod/assign/db/install.xml#L7-L58
[submissionschema]: https://github.com/moodle/moodle/blob/cfe123f26fc7071981fe949cb16cd5a08a8234f1/public/mod/assign/db/install.xml#L59-L82
[gradeschema]: https://github.com/moodle/moodle/blob/cfe123f26fc7071981fe949cb16cd5a08a8234f1/public/mod/assign/db/install.xml#L83-L104
[flagsschema]: https://github.com/moodle/moodle/blob/cfe123f26fc7071981fe949cb16cd5a08a8234f1/public/mod/assign/db/install.xml#L136-L154
