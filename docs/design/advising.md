# Design notes: Advising

Implementation decisions, data model and background for the `advising` module. The requirements themselves are in [the SRS module file](../srs/modules/advising.md); this file explains how the new system meets them and may change without changing a requirement.

## MDL-22648: why Moodle has no course prerequisites

**The ticket.** [MDL-22648](https://moodle.atlassian.net/browse/MDL-22648) "Restrict course availability based on prerequisite course completion" is a *New Feature* request opened in June 2012 and still unresolved (status category "To Do", no assignee). It has 99 votes and 73 watchers. Components: Course, Course completion, Restrict access. The request: tie a course's availability to the completion of another course, for example "finish the online orientation before your other courses open". At least four later requests were closed as duplicates of it (MDL-37038, MDL-39053, MDL-46104, MDL-49300).

**Why it is still missing.**
1. **The name existed, the feature did not.** The course completion criterion "Completion of other courses" was originally labelled "Course prerequisites". It only decides whether course Y counts as *complete*, so it was renamed to "Completion dependencies" (MDL-22259) to stop the confusion. The code still calls the variable `$prerequisite` (`lib/completionlib.php` `aggregate_completions()`).
2. **Access restrictions stop at the course boundary.** The availability API works on activities and sections inside one course; none of the six core conditions can refer to another course (REQ-ADV-08). Extending restrictions to the course level was a separate request (MDL-64817).
3. **Enrolment is spread over plugins.** Each enrolment method (manual, self, cohort, payment, …) decides on its own whether a user may join, and none of them looks at completion. A community patch (2012–2014) added a prerequisite check to self enrolment only. In review, the required work was listed as: a database table with indexes, backup and restore, a hook so every enrolment plugin can opt in or out, a capability that lets teachers enrol users who have not met the prerequisite, and unit and Behat tests. The patch was not finished and the ticket has had no owner since.

**How our system handles it (REQ-ADV-09, #6).** The advising module owns the rule, so it is checked in one place instead of in every enrolment plugin:
- A course lists its prerequisite courses (`adv_prerequisite`); all of them must be completed (AND).
- `PrerequisiteService.check(student, course)` in `advising.api` answers allowed / not allowed with a reason and the missing courses. The course module calls it before any enrolment, and the study planner uses it to order courses.
- "Completed" means the same as in Moodle (a completion time is set), so the golden master compares the new decision with Moodle's completion status.
- Planned next: teacher or advisor override (the capability asked for in the ticket review), and the rule in the enrolment flow of the course module.

## Data model

From `lib/db/install.xml`. Only the columns these rules use are listed.

| Table | Key columns | Constraints and notes |
|---|---|---|
| `course_modules` / `course_sections` | `id`, `course`, `availability` (JSON text, null = no restriction), `completion` (0 none, 1 manual, 2 automatic) | The restriction tree is stored as JSON per activity or section, not in its own table. |
| `course_modules_completion` | `id`, `coursemoduleid` → `course_modules.id`, `userid`, `completionstate` (0 incomplete, 1 complete, 2 complete pass, 3 complete fail), `overrideby`, `timemodified` | No row = incomplete. **Unique** (`userid`, `coursemoduleid`). |
| `course_completion_criteria` | `id`, `course`, `criteriatype` (1 self … 8 course), `module`, `moduleinstance`, `courseinstance` (type 8: the other course), `enrolperiod`, `timeend`, `gradepass`, `role` | One row per criterion. The meaning of the columns depends on `criteriatype`. |
| `course_completion_aggr_methd` | `id`, `course`, `criteriatype` (null = overall), `method` (1 ALL, 2 ANY), `value` | **Unique** (`course`, `criteriatype`). No row = ALL. |
| `course_completion_crit_compl` | `id`, `userid`, `course`, `criteriaid` → `course_completion_criteria.id`, `gradefinal`, `unenroled`, `timecompleted` | **Unique** (`userid`, `course`, `criteriaid`). One row per criterion the user has met. |
| `course_completions` | `id`, `userid`, `course`, `timeenrolled`, `timestarted`, `timecompleted` (null = not complete), `reaggregate` | **Unique** (`userid`, `course`). `reaggregate > 0` tells `completion_regular_task` to recalculate. |

New system (#6): `adv_course`, `adv_student`, `adv_prerequisite` (`course`, `prerequisite`, primary key on both, a course cannot require itself) and `adv_course_completion` (`username`, `course`, `time_completed`), see `backend/src/main/resources/db/migration`.

## Observations for the new system
- **"Complete" excludes "complete and failed".** student3 submitted Assignment 1 and got 40 (pass grade 50). For Moodle the activity is complete but failed, so a "must be complete" restriction stays closed, while an "incomplete" restriction opens. Our completion states must keep these four values.
- **Course completion lags.** Right after the sample data is loaded, CS201's "Completion of other courses: CS101" criterion is still unmet for student1 and student2 until `completion_regular_task` runs (also noted in `tests/golden-master/README.md`). The new system should update completion when the grade is saved. *Implemented:* activities report their state through `CompletionService`, and course completion (and every course that depends on it) is updated in the same transaction.
- **Boundaries are not symmetric.** Date "from" and grade "minimum" are inclusive, date "until" and grade "maximum" are exclusive. Golden master tests must check both edges.
- **Missing activities fail closed.** A restriction on a deleted activity is never met, even when negated. This is safe behaviour worth keeping.
- **Restrictions are enforced on the server.** Opening a restricted item by its URL fails, not only the link in the UI.

## Presentation slide (Nov 25)
**Advising: what Moodle does today, and what it cannot do**
- Moodle has no advising module; the closest rules are access restrictions and course completion
- 8 preserved requirements (`REQ-ADV-01`…`08`), 39 scenarios checked in a running Moodle 5.3.1, all as documented
- Restrictions: AND / OR / NOT trees of completion, date and grade conditions, with exact edges (from ≥, until <, min ≥, max <)
- "Completion of other courses" only decides completion: student3 is in CS201 without passing CS101
- MDL-22648: requested since 2012, 99 votes, still open, because enrolment is spread over plugins
- Our answer (`REQ-ADV-09`): one prerequisite check in the advising module, live demo `GET /api/advising/prerequisite-check`
