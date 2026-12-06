# Design notes: Courses & enrolment

Implementation decisions, data model and background for the `course` module. The requirements themselves are in [the SRS module file](../srs/modules/course.md); this file explains how the new system meets them and may change without changing a requirement.

## Data model

From `lib/db/install.xml`. Only the columns these rules use are listed.

| Table | Key columns | Constraints and notes |
|---|---|---|
| `course` | `id`, `category` → `course_categories.id`, `fullname` (1333), `shortname` (255), `idnumber` (100), `startdate`, `enddate` (0 = none), `visible`, `format`, `enablecompletion` | Indexes on `shortname`, `idnumber` and `category` are **not unique**; uniqueness is only checked in PHP (REQ-CRS-09). `id = 1` is the site front page. |
| `course_categories` | `id`, `name` (255), `idnumber` (100, nullable), `parent` → `course_categories.id` (0 = top), `depth`, `path` (e.g. `/2/5`), `visible`, `visibleold`, `coursecount` | No unique index on `idnumber`; checked in PHP. |
| `enrol` | `id`, `courseid` → `course.id`, `enrol` (plugin: `manual`, `self`, …), `status` (0 enabled, 1 disabled), `roleid` → `role.id` (default role), `enrolperiod`, `enrolstartdate`, `enrolenddate`, `password` (self enrolment key), `customint3` (self: max enrolled), `customint5` (self: cohort), `customint6` (self: allow new enrolments) | One row per enrolment method per course. The meaning of `customint*` depends on the plugin. |
| `user_enrolments` | `id`, `enrolid` → `enrol.id`, `userid` → `user.id`, `status` (0 active, 1 suspended), `timestart`, `timeend` (0 or 2147483647 = no end), `modifierid` | **Unique** index on (`enrolid`, `userid`). |
| `role_assignments` (identity module, #7) | `roleid`, `contextid` (course context), `userid`, `component`, `itemid` | The role a user has in the course. The enrolment and the role are stored separately. |

## Observations for the new system
- **Prerequisites are not checked at enrolment.** In the sample data, student3 is enrolled in CS201 without having completed CS101. Moodle allows this, which is the gap MDL-22648 describes; the advising module (#4, #6) handles it.
- **Uniqueness depends on PHP checks only** (see REQ-CRS-09). Moodle's own comparison is case-sensitive on PostgreSQL.
- **An enrolment with end before start** is saved and silently never becomes active. No error is shown when it is created through the API.
- **The self-enrolment limit also counts suspended users**, so suspending users does not free up places.
- **"Enrolled" and "active" are different things** in Moodle (`is_enrolled($onlyactive = false/true)`). Reports and the golden master tests have to say which one they compare.

## Presentation slide (Nov 25)
**Courses & enrolment: what Moodle does today**
- 9 requirements (`REQ-CRS-01`…`09`): 8 preserved, 1 new; 45 scenarios checked in a running Moodle 5.3.1, all as documented
- Course: unique short name (case-sensitive), end date ≥ start date, created only with `moodle/course:create`
- Enrolment = membership (`user_enrolments`) + role; access only while active: not suspended, method on, inside the time window
- Self enrolment: 8 conditions (key, capacity, dates, cohort, …)
- Found gaps: no DB uniqueness, end-before-start enrolments accepted, prerequisites not checked (MDL-22648) → REQ-CRS-09 and the advising module
