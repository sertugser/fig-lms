# Security KPIs: Moodle baseline and new system

Baseline for Moodle 5.3.1 (`v5.3.1`, commit `cfe123f2`), the version used by `infra/`. Measurements were made against the local Docker Compose instance and its sample data on 2026-11-22. These are development baselines, not a production security certification.

## OWASP areas in scope

- **A01: Broken Access Control** — course, activity, grade, enrolment, and role access across direct URLs and changed IDs.
- **A03: Injection** — a harmless SQL metacharacter in course search; this is a smoke check, not a penetration test.
- **A05: Security Misconfiguration** — password, account lockout, and session settings.
- **A07: Identification and Authentication Failures** — valid/invalid credentials and account lockout behavior.

## Checks and proposed targets

Targets are proposals for the new system. “Allowed” below is intentional only for the role/action pair shown.

| KPI | OWASP | Definition / unit | Moodle baseline | Proposed target | How measured |
|---|---|---|---|---|---|
| SEC-01 | A01 | Cross-course direct URL access / allow or deny | A student not enrolled in CS201 who requested `/course/view.php?id=3` was redirected to `/enrol/index.php?id=3`; course content was not served. | Deny 100% of unauthorised course requests, independent of URL/ID. | Log in as `student5` and request the CS201 course URL directly; verify only the enrolment page is shown. |
| SEC-02 | A01 | Enrolled course access / allow or deny | `student1` opened enrolled CS101; HTTP 200 and course title displayed. | Allow enrolled users and deny non-enrolled users in 100% of checks. | Log in as `student1`; request `/course/view.php?id=2`, then compare with SEC-01. |
| SEC-03 | A01 | Student assignment grading access / allow or deny | `student1` could view the assignment but not its grading page; the grading request returned HTTP 404 and `mod/assign:grade` was false. | Deny 100% of student grading attempts, including direct requests. | Log in as `student1`; request `/mod/assign/view.php?id=1&action=grading`; confirm denial and verify the capability with `measure.php`. |
| SEC-04 | A01 | Teacher/manager grading access / allow or deny | `teacher1` and the same normal account temporarily assigned the `manager` role in CS101 opened the grading URL; both returned HTTP 200 with the submissions page. The original teacher role was restored. | Allow only assigned teachers/managers in 100% of checks. | Log in as `teacher1` and as the temporary course manager; request the SEC-03 URL and verify `mod/assign:grade`. |
| SEC-05 | A01 | Assignment creation / role-capability result | `moodle/course:manageactivities`: student **false**, editing teacher **true**, course manager **true**, site admin **true**. | Match the approved role matrix in 100% of checks. | Run [`measure.php`](security/measure.php) after sample-data load; the manager role was checked separately with a temporary course role assignment. |
| SEC-06 | A01 | Manual enrolment / role-capability result | `enrol/manual:enrol`: student **false**, editing teacher **true**, course manager **true**, site admin **true**. | Match the approved role matrix in 100% of checks. | Run [`measure.php`](security/measure.php); the manager role was checked separately with a temporary course role assignment. |
| SEC-07 | A07 | Invalid-password authentication / authenticated session count | A wrong password for `student1` did not create an authenticated session. | Zero authenticated sessions for invalid credentials. | Submit one wrong password through the login form and request `/my/` in the same cookie session; it returns to login. |
| SEC-08 | A07 | Failed-login lockout / attempts and seconds | Lockout threshold **0 (disabled)**; configured window **1,800 s** and duration **1,800 s**. | Enable throttling; proposed threshold 5 failures per 15 min and a 15 min lockout, with recovery and source-level throttling to limit account-lockout abuse. | Read the live `$CFG` values via `measure.php`; test the configured threshold only on disposable accounts. |
| SEC-09 | A07 | Password policy / length and character classes | Policy enabled; minimum **8** characters, at least **1** digit, lowercase, uppercase, and non-alphanumeric character. `passwordpolicycheckonlogin` is **0**. | Minimum 12 characters; enforce policy for new/reset passwords and review legacy accounts without forcing unsafe shared-password changes. | Read the live `$CFG` values via `measure.php`; defaults are in `admin/settings/security.php`. |
| SEC-10 | A05 | Inactive session timeout / seconds | **28,800 s (8 h)**. | At most **7,200 s (2 h)** for an inactive authenticated session. | Read `$CFG->sessiontimeout` via `measure.php`; Moodle's setting default is in `admin/settings/server.php`. |
| SEC-11 | A03 | SQL error disclosure from search input / HTTP status and database-error count | Authenticated course search with the literal input `' OR '1'='1` returned HTTP 200 and a normal “Search results” page; no SQL/database error was present. | Zero SQL errors and no results beyond those permitted by the user's role. | Log in as a sample student and repeat the same URL-encoded search input; inspect status, result set, and response for database errors. |

The built-in Moodle `admin` account is a site administrator, not an ordinary `manager` role assignment. Its positive capability results are a bootstrap-admin control only. The normal manager role was independently checked by temporarily changing `teacher1`'s CS101 role assignment to `manager`, logging in, opening the course and grading page, then restoring the original `editingteacher` assignment. This tests a course-scoped manager, not a site-wide manager.

## Repeat the measurements

From the repository root, follow the start and sample-data steps in [`infra/README.md`](../../infra/README.md). Do not commit `infra/.env`.

1. Start Moodle with `docker compose -f infra/docker-compose.yml up -d`, wait for the Moodle health check, and load data with `docker compose -f infra/docker-compose.yml exec -T -u www-data moodle php /opt/fig/sample-data/load.php`.
2. Log in using `admin` / `MOODLE_ADMIN_PASSWORD`, `teacher1` / `SAMPLE_USER_PASSWORD`, and `student1` / `SAMPLE_USER_PASSWORD` from the local `infra/.env`.
3. Check SEC-01 through SEC-04 with the exact URLs in the table. The sample IDs are course CS101 `2`, course CS201 `3`, and the CS101 assignment module `1`; confirm them against the UI if the sample data changes.
4. Copy and run the capability/configuration probe:
   ```powershell
   docker compose -f infra/docker-compose.yml cp docs/kpi/security/measure.php moodle:/tmp/security-measure.php
   docker compose -f infra/docker-compose.yml exec -T -u www-data moodle php /tmp/security-measure.php
   ```
5. Repeat SEC-07 and SEC-11 in a fresh browser session. Do not use real accounts or production data for failed-login threshold tests.
6. To repeat the manager-role check, use only a disposable local database: temporarily assign `teacher1` the `manager` role in CS101, verify the login, course, and grading checks, then restore `editingteacher`. Do not leave the sample account's role changed.

Raw results (without passwords or tokens) are in [`security/results.json`](security/results.json). The optional OWASP ZAP baseline scan was not run for this baseline; it was run for both systems on 2026-11-28, see below.

## New system (2026-11-28)

[`security/measure-fig.sh`](security/measure-fig.sh) runs the same eleven checks against the running new system (`infra/docker-compose.yml`, sample data), through the UI's origin as a browser would, and writes [`security/results-fig.json`](security/results-fig.json). It makes 30 checks; **all 30 meet their target**.

| KPI | Moodle baseline | New system | Target met |
|---|---|---|---|
| SEC-01 | Redirected to the enrolment page | `student5` gets 403 for CS201's access check, assignment list, participants and own grades | yes |
| SEC-02 | 200 | `student1` gets CS101's assignment list (200) | yes |
| SEC-03 | Grading page 404, `mod/assign:grade` false | Grading list 403, grading `student2` directly 403, `mod/assign:grade` false | yes |
| SEC-04 | Teacher and course manager 200 | Teacher and a course manager 200 | yes |
| SEC-05 | Student false; teacher, manager, admin true | The same, and creating an assignment as a student is 403 | yes |
| SEC-06 | Student false; teacher, manager, admin true | The same, and enrolling a user as a student is 403 | yes |
| SEC-07 | No session after a wrong password | 401, and the same cookie session is still not logged in (401) | yes |
| SEC-08 | Lockout off (threshold 0) | The right password works after 4 failures and is refused after 5 (locked for 15 min) | yes |
| SEC-09 | 8 characters, all four character classes | 12 characters, all four classes; an 11-character password is refused (`PASSWORD_POLICY`) | yes |
| SEC-10 | 8 h | 2 h (7,200 s) | yes |
| SEC-11 | No SQL error | `' OR '1'='1` as course short name and as username: 404, no database error in the answer | yes |

- The course manager of SEC-04..06 is a throwaway account the script creates and enrols as manager in CS101, the way the Moodle check used a temporary manager role; SEC-08 locks a second throwaway account. Run the script only on a test database.
- The new system has no course search, so SEC-11 puts the same input into two path parameters that reach the database (course short name, username). Every query goes through Spring `JdbcClient` with `?` parameters (only constant column lists are joined into the SQL text), so the input is only ever a value.

### OWASP ZAP baseline scan

ZAP 2.17.0 (`zaproxy/zap-stable`, `zap-baseline.py`, 2-minute spider, passive rules only) against both systems on the same machine and day. Reports: [`security/zap/`](security/zap/).

| | Moodle 5.3.1 (port 8000) | New system (port 8081) |
|---|---|---|
| Failures | 0 | 0 |
| Warnings | 12 | 1 |
| High | 1: PHP version with known vulnerabilities (PHP 8.3.37 is reported as outdated) | – |
| Medium | 2: no Content-Security-Policy header; forms without anti-CSRF token (ZAP's name check; Moodle uses `sesskey`) | – |
| Low | 5: server version and `X-Powered-By` disclosed, no `X-Content-Type-Options`, Unix timestamps in pages, big redirect | – |
| Informational | 4 | 1: "Modern Web Application" (the UI is a JavaScript application, so ZAP suggests its AJAX spider) |

The new system's first scan also warned that nginx showed its version in the `Server` header (low); `server_tokens off` in `frontend/nginx.conf` fixed it, and the report above is the scan after the fix. The baseline scan only looks at the pages and answers it finds; it does not log in and does not attack, so it complements the checks above and is not a penetration test.

Repeat it (both systems running):
```bash
mkdir -p docs/kpi/security/zap && chmod 777 docs/kpi/security/zap
for t in fig:http://localhost:8081 moodle:http://localhost:8000; do
  docker run --rm --network host -v "$PWD/docs/kpi/security/zap:/zap/wrk:rw" zaproxy/zap-stable \
    zap-baseline.py -t "${t#*:}" -m 2 -J "zap-${t%%:*}.json" -r "zap-${t%%:*}.html" -I
done
```
`--network host` works on Linux; on Docker Desktop use `host.docker.internal` instead of `localhost`.
