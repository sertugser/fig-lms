# Moodle 5.3.1 → new system: data mapping

What `MoodleImport` copies, table by table, and what it leaves out on purpose. "Left out" rows are counted and listed with their reason in the migration report; a row the new schema **rejects** is an error, and the whole migration is rolled back.

## Rules for all tables
- **Moodle is only read.** The new system's database is written in one transaction.
- **Running it again changes nothing.** Every migrated row is found again: rows with their own id through `mig_id_map` (entity, Moodle id → new id), the others by their primary or unique key. A row is updated only when a value differs; `./migrate.sh --expect-no-changes` checks that a second run adds and updates nothing.
- **Sample rows are adopted, not copied.** A Moodle row that is not mapped yet and already exists in the new system (the Flyway sample data) is found by its natural key (username, course short name, category idnumber, …) and updated in place. Its id stays, so data that exists only in the new system keeps pointing at it. A row that another Moodle row adopted already is never adopted twice: two Moodle assignments with the same name in one course stay two assignments.
- **Nothing is deleted** in the new system, also not on a later run: a role assignment or enrolment removed in Moodle after a migration stays in the new system, and `Verify` then reports it as "only in the new system". Data that Moodle does not have stays: course credits, advisors and approval requests (`adv_course_credit`, `adv_advisor`, `adv_approval_request`), prerequisites (`adv_course_prerequisite`), the curriculum and preferences (`pln_*`).
- **Times.** Moodle stores Unix seconds and `0` for "not set"; the new system stores `TIMESTAMP WITH TIME ZONE` and `NULL`. Required times that are `0` in Moodle become 1970-01-01 (creation times) or fall back to a related time (course start → creation time).

## Identity
| Moodle | New system | Mapping |
|---|---|---|
| `user` | `idn_user` | `username` (lower case), `firstname`, `lastname`, `email`, `suspended`. `site_admin` from the `siteadmins` setting. New accounts: `sample_account = FALSE`, `created_at` from `timecreated`. Adopted accounts keep `created_at`, `sample_account` and their password. |
| `user.password` | – | **Not migrated.** Moodle stores SHA-512 crypt (`$6$…`), which Spring Security cannot check. A new migrated account has no password and cannot log in; a password reset for such accounts is follow-up work. The sample accounts keep `SAMPLE_USER_PASSWORD`. |
| `user` (deleted) | – | Left out: Moodle overwrites the username and email of a deleted user. |
| `user` (guest) | – | Left out: the `siteguest` account. Guest access in the new system needs no account. |
| `user.auth` | – | Accounts of every authentication plugin become local accounts (noted in the report). |

## Course and enrolment
| Moodle | New system | Mapping |
|---|---|---|
| `course_categories` | `crs_category` | `name`, `idnumber` (empty → `NULL`), `parent` → `parent_id`, `depth`, `visible`, `visibleold`. `path` is rebuilt from the new ids. Moodle's default "Category 1" is migrated too. |
| `course` | `crs_course` | `category`, `fullname`, `shortname`, `idnumber`, `startdate`, `enddate` (`0` → `NULL`), `visible`, `showgrades` → `show_grades`, `timecreated` → `created_at`. The site front page (`format = 'site'`, course 1) is left out. |
| `enrol` | `crs_enrol_method` | `manual`, `self`, `guest` → `MANUAL`, `SELF`, `GUEST`; `status = 0` → `enabled`; `roleid` → `default_role`; `enrolperiod`, `enrolstartdate`, `enrolenddate`; `password` → `enrolment_key` (self, guest); self only: `customint3` → `max_enrolled`, `customint6` → `allow_new`. Other plugins (cohort, meta, …) are left out, and so is a second instance of the same method in one course (Moodle allows several, the new system has one per method). |
| `user_enrolments` | `crs_user_enrolment` | `status` 0/1 → `ACTIVE`/`SUSPENDED`, `timestart`, `timeend`, `timecreated`, `modifierid` → `modified_by`. |
| `role_assignments` + `context` | `crs_role_assignment` | Course context (`contextlevel = 50`) only; roles `student`, `teacher`, `editingteacher`, `manager`. Site, category and activity roles are left out. |
| `course.summary`, `format`, `lang`, `newsitems`, `showactivitydates`, `enablecompletion`, `groupmode`; `course_sections`, `groups`, `groups_members`, `role_names`, `tag_instance` | – | **Not migrated yet** (REQ-CRS-12..15 came after the migration): migrated courses get the defaults of V12, and their sections 0..4 are created on first use. |

## Grading
| Moodle | New system | Mapping |
|---|---|---|
| `grade_categories` | `grd_category` | `fullname`, `parent`, `aggregation`: 0 → `MEAN`, 10 → `WEIGHTED_MEAN`, 2 → `MEDIAN`, 4 → `MIN`, 6 → `MAX`. Other methods (natural = 13, the default of Moodle and of the sample data) are stored as `MEAN` and noted, because the new system does not implement them (REQ-GRD-01). `droplow`, `keephigh` (drop wins, REQ-GRD-04), `aggregateonlygraded`. |
| `grade_items` | `grd_item` | `itemtype` course/category/mod/manual → `COURSE`/`CATEGORY`/`ACTIVITY`/`MANUAL`. Totals point at their category through `iteminstance` in Moodle and through `category_id` in the new system. Activity items of assignments get `source = assignment:<id>` and are linked from `asg_assignment.grade_item_id`; items of other activities are left out. `gradepass = 0` → `NULL`; `weight` = `aggregationcoef` when the item's category (for a category total: the parent category) is a weighted mean, else 1. |
| `grade_grades` | `grd_grade` | Items of type mod and manual: `rawgrade`, `finalgrade`, `hidden`, `locked`, `usermodified` → `grader_id`. **Left out:** course and category totals (Moodle caches them, the new system calculates them) and empty placeholder rows (no grade, not hidden, not locked). |

## Assignment
| Moodle | New system | Mapping |
|---|---|---|
| `assign` + `course_modules` + `assign_plugin_config` | `asg_assignment` | Dates, `submissiondrafts`, `requiresubmissionstatement`, `grade` → `max_grade`, pass grade from the grade item, `attemptreopenmethod` (`manual`/`automatic`/`untilpass`; any other value, such as the older `none`, becomes `MANUAL` with one attempt, so no attempt can be added), `maxattempts`, online text and file plugin settings, `availability` (copied as is), completion: `completiongradeitemnumber` set → `GRADE`, `completionsubmit` → `SUBMIT`, else `NONE`. Assignments graded with a scale or not graded are left out. |
| `assign_submission` + `assignsubmission_onlinetext` | `asg_submission` | `attemptnumber`, `status` (upper case), `latest`, online text. Group submissions (`userid = 0`) are left out. |
| `assign_grades` | `asg_grade` | `grade` (`-1` = "no grade yet" → `NULL`), `grader`. |
| `assign_overrides` | `asg_override` | User overrides; group overrides are left out. |
| `assign_user_flags` | `asg_user_flag` | `locked`, `extensionduedate`. |
| `files` | – | **Not migrated.** The sample data has no user files, only Moodle's own images of the PDF annotation tool. Copying file contents from `moodledata/filedir` into the files module is future work; the report counts such rows. |

## Advising (completion)
| Moodle | New system | Mapping |
|---|---|---|
| (one per migrated assignment) | `adv_activity` | Key `assignment:<id>`, course, name. |
| `course_modules_completion` | `adv_activity_completion` | `completionstate` 0/1/2/3 → `INCOMPLETE`/`COMPLETE`/`COMPLETE_PASS`/`COMPLETE_FAIL`. Assignments only. |
| `course_completion_criteria` | `adv_completion_criterion` | Types 1 self, 2 date, 4 activity (assignments), 6 grade, 7 role, 8 course. Unenrolment (3) and duration (5) are left out. |
| `course_completion_aggr_methd` | `adv_completion_aggregation` | `criteriatype NULL` → `OVERALL`; method 1/2 → `ALL`/`ANY`. |
| `course_completions` | `adv_course_completion` | `timecompleted` (`NULL` = not complete). |
| `course_completion_crit_compl` | `adv_criterion_mark` | Self and role criteria only. Moodle does not store who marked a role criterion; the site administrator is recorded. The completion of activity, course, date and grade criteria is left out, because Moodle caches it and the new system works it out. |

## Found while migrating
- **The sample submissions are drafts in Moodle.** The sample assignment has `submissiondrafts = 1`, so Moodle keeps the four submissions as `draft`. The Flyway sample data of the new system has them as `SUBMITTED`. After the migration the new system has Moodle's `DRAFT`. `Verify` shows this difference when it runs before the migration (`MoodleImportTest.normal_verifyNoticesWhatTheSampleDataDoesDifferently`).
- **Course dates differ by the time zone.** The Moodle sample courses start at midnight in Moodle's time zone (Europe/London, summer time on 28 Sep 2026, so 23:00 UTC the day before); the Flyway sample data uses midnight UTC. The migration takes Moodle's exact time.
