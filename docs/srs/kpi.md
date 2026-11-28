# KPI table

All KPIs of the project in one table, with the Moodle 5.3.1 baseline, the target and the measured value of the new system. The numbers are copied from the category files under [`docs/kpi/`](../kpi/), which also hold the raw data and the steps to repeat each measurement. If a number changes there, change it here in the same PR.

Baselines were measured on 2026-11-22/23 on Moodle `v5.3.1` (`cfe123f2`) with the sample data from `infra/sample-data`. Usability lists the five flows in the order FLOW-01 submit an assignment, FLOW-02 view own grade, FLOW-03 create an assignment, FLOW-04 grade a submission, FLOW-05 self-enrol.

| KPI | Category | Unit | Moodle baseline | Target (new system) | New system (2026-11-28) | How measured | Owner |
|---|---|---|---|---|---|---|---|
| MAINT-01 Mean cyclomatic complexity | Maintainability | CCN per function | 3.3 to 4.8 per module (planner ref. 2.4) | ≤ 3.0 per module | 1.6 to 2.6 per module (met) | lizard over the module's production code, [`measure.py`](../kpi/maintainability/measure.py) | @ogithup |
| MAINT-02 Max complexity | Maintainability | CCN | 31 to 107 per module | ≤ 15 for every method (CI rule) | 14 backend, 11 frontend (met, CI rule) | lizard, highest CCN of any method | @ogithup |
| MAINT-03 Complex-function share | Maintainability | % of functions with CCN > 10 | 5.8 to 10.2 % (planner ref. 2.3 %) | ≤ 2 % | 0.0 to 2.9 % (missed: advising 2.5, assignments 2.8, grading 2.9 %) | lizard | @ogithup |
| MAINT-04 Test size ratio | Maintainability | test lines / production lines | 0.44 to 0.97 | ≥ 0.8 per module | 0.28 to 0.61 (missed) | cloc, files under `/tests/` vs the rest | @ogithup |
| MAINT-05 Test coverage | Maintainability | % line coverage | 24.3 to 60.3 % per module (5 modules: 30.8 %) | ≥ 80 % per module (decided 2026-11-23) | 86.4 to 94.4 % per module (met, CI rule) | PHPUnit + PCOV on Moodle; [phpunit-coverage](../kpi/maintainability/phpunit-coverage/README.md) | @ogithup |
| SEC-01 Cross-course URL access | Security (A01) | allow / deny | Non-enrolled student redirected to the enrolment page; no content served | Deny 100 % of unauthorised course requests | 403 for every CS201 call as `student5` (met) | Direct URL as `student5` | @HasanBasriEngin |
| SEC-02 Enrolled course access | Security (A01) | allow / deny | Enrolled student allowed (HTTP 200) | Allow enrolled, deny others, 100 % | 200 (met) | Direct URL as `student1` | @HasanBasriEngin |
| SEC-03 Student grading access | Security (A01) | allow / deny | Denied (HTTP 404, no `mod/assign:grade`) | Deny 100 %, also for direct requests | 403, also for a direct grade call (met) | Grading URL as `student1` | @HasanBasriEngin |
| SEC-04 Teacher/manager grading access | Security (A01) | allow / deny | Allowed for teacher and course manager (HTTP 200) | Allow only assigned teachers and managers | 200 for teacher and a course manager (met) | Grading URL as `teacher1` and a temporary manager | @HasanBasriEngin |
| SEC-05 Assignment creation rights | Security (A01) | capability per role | student no; teacher, manager, admin yes | Match the role matrix in 100 % of checks | Matches the matrix; direct creation as student 403 (met) | [`measure.php`](../kpi/security/measure.php) | @HasanBasriEngin |
| SEC-06 Manual enrolment rights | Security (A01) | capability per role | student no; teacher, manager, admin yes | Match the role matrix in 100 % of checks | Matches the matrix; direct enrolment as student 403 (met) | [`measure.php`](../kpi/security/measure.php) | @HasanBasriEngin |
| SEC-07 Invalid password | Security (A07) | authenticated sessions | 0 | 0 | 0 (met) | One wrong password, then `/my/` | @HasanBasriEngin |
| SEC-08 Failed-login lockout | Security (A07) | attempts, seconds | Disabled (threshold 0) | 5 failures per 15 min, 15 min lockout | Locked after 5 failures (met) | `$CFG` values via `measure.php` | @HasanBasriEngin |
| SEC-09 Password policy | Security (A07) | characters, classes | 8 characters + 4 character classes; not checked at login | ≥ 12 characters | 12 characters + 4 classes (met) | `$CFG` values via `measure.php` | @HasanBasriEngin |
| SEC-10 Inactive session timeout | Security (A05) | seconds | 28,800 (8 h) | ≤ 7,200 (2 h) | 7,200 (met) | `$CFG->sessiontimeout` | @HasanBasriEngin |
| SEC-11 SQL error disclosure | Security (A03) | DB errors shown | 0 (search for `' OR '1'='1` returned a normal page) | 0 | 0 (met) | Course search as a student | @HasanBasriEngin |
| USAB-01 Click count | Usability | clicks per flow | 6, 2, 8, 7, pending | 6, 2, 6, 5, 3 | not measured yet | Human-operated runs, counting rules in [usability.md](../kpi/usability.md) | @SercanFurkan |
| USAB-02 Step count | Usability | actions per flow | 7, 2, 9, 8, pending | 7, 2, 7, 6, 4 | not measured yet | Human-operated runs | @SercanFurkan |
| USAB-03 Page loads | Usability | documents per flow | 6, 2, 4, 4, pending | 5, 2, 2, 3, 3 | not measured yet | Human-operated runs, browser network log | @SercanFurkan |
| USAB-04 Form fields | Usability | controls per flow | 1, 0, 1, 1, pending | 1, 0, 1, 1, 1 | not measured yet | Human-operated runs | @SercanFurkan |
| PERF-01 Login time | Performance | ms (median / p95) | 90.1 / 115.8 | p95 ≤ 115 ms | 86.8 / 99.9; Moodle there 198.0 / 240.8 (met) | k6, [`moodle-perf.js`](../kpi/performance/moodle-perf.js): login POST + redirect to the dashboard; median over 3 runs | @efekanegeli2 |
| PERF-02 Course page | Performance | ms (median / p95) | 37.6 / 40.4 | p95 ≤ 40 ms | 10.8 / 13.7; Moodle there 87.3 / 112.0 (met) | k6, [`moodle-perf.js`](../kpi/performance/moodle-perf.js): course page, enrolled student; median over 3 runs | @efekanegeli2 |
| PERF-03 Assignment page | Performance | ms (median / p95) | 49.9 / 59.2 | p95 ≤ 60 ms | 15.8 / 22.1; Moodle there 129.9 / 150.8 (met) | k6, [`moodle-perf.js`](../kpi/performance/moodle-perf.js): submission status page, student; median over 3 runs | @efekanegeli2 |
| PERF-04 Gradebook | Performance | ms (median / p95) | 46.9 / 51.1 | p95 ≤ 50 ms | 14.9 / 18.3; Moodle there 124.5 / 141.7 (met) | k6, [`moodle-perf.js`](../kpi/performance/moodle-perf.js): grader report, teacher; median over 3 runs | @efekanegeli2 |
| PERF-05 REST call | Performance | ms (median / p95) | 12.0 / 15.6 | p95 ≤ 15 ms | 2.4 / 3.2; Moodle there 34.6 / 41.5 (met) | k6, [`moodle-perf.js`](../kpi/performance/moodle-perf.js): `core_course_get_courses`; median over 3 runs | @efekanegeli2 |
| PERF-06 Course page under load | Performance | ms (median / p95) | 80.3 / 158.5, 0 % errors | p95 ≤ 160 ms, 0 % errors | 12.4 / 21.5, 0 % errors; Moodle there 105.3 / 150.8 (met) | k6, [`moodle-perf.js`](../kpi/performance/moodle-perf.js): 20 concurrent students for 60 s; median over 3 runs | @efekanegeli2 |

Notes:
- **MAINT:** the advising baseline (Moodle `availability`, `completion`, `lib/completionlib.php`) is 9,111 lines, mean CCN 3.61, max 31, coverage 60.3 %. Per-module numbers: [maintainability.md](../kpi/maintainability.md).
- **SEC:** development baselines on the local Docker instance, not a security certification. The new system was checked with [`measure-fig.sh`](../kpi/security/measure-fig.sh) (30 of 30 checks pass). A ZAP baseline scan of both systems on 2026-11-28 found 12 warnings for Moodle and 1 informational one for the new system ([security.md](../kpi/security.md)).
- **USAB:** FLOW-05 is still pending a completed human run; the URL-assisted run gave 4 / 6 / 4 / 1. Usability IDs `USAB-01`…`04` are given here; [usability.md](../kpi/usability.md) names them by their names (click count, …).
- **PERF:** from [performance.md](../kpi/performance.md) (#41, measured 2026-11-22 on an Apple M2 laptop). Server response time only, warm cache, very small dataset; only comparable on the same machine with the same data. Targets: the new system must not be slower than Moodle. The new system's numbers were measured on 2026-11-28 on another machine (a cloud Linux container), alternating with Moodle, so the Moodle numbers of that day are given next to them; the target is met when the new system's p95 is not above Moodle's on the same machine.
- **MAINT, new system:** measured with [`measure-fig.py`](../kpi/maintainability/measure-fig.py) on 2026-11-28; CI fails on a method above CCN 15 or a module below 80 % line coverage.
- **USAB, new system:** the human-operated runs on the new UI are still to be done.
