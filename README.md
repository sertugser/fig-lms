# Fig LMS

**AI-assisted modernization of selected Moodle subsystems.**

## Scope
| Module | Flows in scope |
|---|---|
| Identity & access | Login, 3 roles (student, teacher, admin), course-level permissions |
| Courses & enrolment | Course creation, teacher assignment, enrolment, course categories |
| Advising | Course prerequisite check (MDL-22648), advisor approval, credit limit |
| Assignments | Assignments with dates, file submission, late-submission rule, drafts and attempts |
| Grading | Grading, weighted mean, students viewing their own grades |
| Study planner (new) | Term-by-term study plan built from prerequisites and credit limits |

Moodle bugs fixed in the new system: MDL-87490, MDL-85503.

## Getting started
- **Tasks:** all work is tracked on the [project board](https://github.com/users/sertugser/projects/3) and grouped by [milestone](https://github.com/sertugser/fig-lms/milestones). Filter issues with `assignee:<your-username>`. If an issue is temporarily assigned to someone else, the real owner is in the **Owner** row at the top of the issue.
- **Moodle source:** we analyse Moodle 5.3.1. Paths in issues are relative to its `public/` folder.
  ```bash
  git clone --depth 1 -b v5.3.1 https://github.com/moodle/moodle.git   # same version as infra/
  ```
- **How to contribute:** see [CONTRIBUTING.md](CONTRIBUTING.md).

## Quick start: the side-by-side demo
Requires Docker (Docker Desktop on macOS/Windows) and bash (on Windows: Git Bash or WSL). From the repository root:
```bash
./demo.sh          # Moodle 5.3.1 and the new system, each with PostgreSQL 17 and the same sample data
```
- The first run creates `infra/.env` (random database passwords, sample passwords from `infra/.env.example`), builds the images and installs Moodle: about 10 minutes, with internet. Later runs take a minute and work offline. The first `./demo.sh migrate` also downloads Maven and the migration's libraries, so run it once while preparing (`./reset.sh` empties the new system again). Both systems answer only on this machine (`localhost`).
- Moodle: http://localhost:8000, `admin` with `MOODLE_ADMIN_PASSWORD`. The new system: http://localhost:8081, `admin`. The sample users `teacher1`, `teacher2`, `student1`..`student5` have `SAMPLE_USER_PASSWORD` in both. The passwords are in `infra/.env`.
- `./demo.sh` also sets the demo settings: in Moodle a lockout after 5 failed logins in 15 minutes (the new system's default), and self enrolment in CS201 in both systems.
- `./demo.sh migrate` copies the Moodle data into the new system and compares every row (demo step 0). `./demo.sh browse-off` turns course browsing off in both systems (step 8, MDL-85503), and `browse-on` turns it back on.
- `./reset.sh` puts both systems back to the demo start (Moodle from the state saved on the first run, the new system with a new database). Run it before every run-through.
- `./demo.sh stop` stops everything and keeps the data.

Without the script: `cp infra/.env.example infra/.env`, `docker compose -f infra/docker-compose.yml up -d`, then `./infra/sample-data/load.sh`. Details, sample data contents, the REST token for the golden master tests and troubleshooting: [infra/README.md](infra/README.md).

## Results
- **Golden master:** the 44 preserved rules give the same result in Moodle and the new system (181 scenarios), and the two bug fixes give the fixed result: `tests/golden-master/run-all.sh`, also in CI.
- **KPIs:** every KPI with the Moodle baseline, the target and the new system's value: [docs/srs/kpi.md](docs/srs/kpi.md); the measurements and how to repeat them are in [docs/kpi/](docs/kpi/).
- **Data migration:** `./infra/migration/verify.sh` (or `./demo.sh migrate`) copies the Moodle data and compares every row: [infra/migration/README.md](infra/migration/README.md).
- **Method and final report:** the modernization process model with checklists and templates, [docs/methodology/](docs/methodology/README.md), and the final project report, [docs/report/final-report.md](docs/report/final-report.md).

### Backend (new system)
Requires Java 21 (Maven is downloaded by the wrapper):
```bash
cd backend
./mvnw verify      # build, tests and the module boundary check (ModularityTest)
```
Windows: use `mvnw.cmd verify`. CI runs the same command on every pull request. In Docker the backend is the `fig-backend` service of `infra/docker-compose.yml`, with its own database `fig-db`.

The database schema comes from Flyway migrations in `backend/src/main/resources/db/migration` (tests use H2 in PostgreSQL mode).
To run the backend locally against PostgreSQL, set `POSTGRES_*` and `SAMPLE_USER_PASSWORD` from `.env.example`, then `./mvnw spring-boot:run`. Uploaded file contents go to `backend/data/files` (`FIG_FILES_ROOT` changes it; the folder is git-ignored).
Accounts are stored in the database. The sample users (`student1`..`student5`, `teacher1`, `teacher2`, `admin`) get the password `SAMPLE_USER_PASSWORD` at startup. Tools and the golden master use HTTP Basic; a browser logs in with `POST /api/identity/login` and keeps a session (2 hours):
```bash
curl -u student3:$SAMPLE_USER_PASSWORD "http://localhost:8080/api/advising/prerequisite-check?student=student3&course=CS201"
# {"student":"student3","course":"CS201","allowed":false,"reason":"PREREQUISITES_MISSING","missingPrerequisites":["CS101"]}
curl -u student1:$SAMPLE_USER_PASSWORD http://localhost:8080/api/grading/courses/CS101/users/student1
curl -u student3:$SAMPLE_USER_PASSWORD http://localhost:8080/api/planning/students/student3/plan
# CS101 in 2027-SPRING, CS201 in 2027-FALL, ... (study planner, ADR-0003)
```
The endpoints of each module are listed in its controller (`*Controller.java`, class comment). Errors always have the body `{"error": CODE, "message": text}`.

### Frontend (new system)
React 18 + Vite + TypeScript ([ADR-0004](docs/adr/0004-frontend-react-vite.md)). Requires Node.js 22 and a running backend:
```bash
cd frontend
npm ci
FIG_BACKEND_URL=http://localhost:8080 npm run dev   # http://localhost:5173, /api is forwarded to the backend
npm test                                           # unit tests
SAMPLE_USER_PASSWORD=... npm run e2e               # the demo steps in a browser (Playwright), see frontend/README.md
```

## Repository layout
```
backend/             Spring Boot application (modules: identity, course, advising, assignment, grading, files, planning)
frontend/            React UI and its browser tests (frontend/e2e, Playwright)
tests/golden-master/ Tests that feed the same inputs to Moodle and the new system and compare results
infra/               Docker Compose, sample data, data migration, demo settings (infra/demo)
demo.sh, reset.sh    The side-by-side demo: start, prepare and reset both systems
docs/srs/            Software requirements specification, KPI table and traceability matrix
docs/kpi/            KPI measurements of Moodle and the new system, with their scripts and raw results
docs/bugs/           The two Moodle bugs the new system fixes (MDL-85503, MDL-87490)
docs/adr/            Architecture decision records
docs/ai-log/         AI usage log
docs/methodology/    Modernization methodology: process model, checklists, templates, literature
docs/report/         Final project report
docs/presentation/   Presentation material in the repository
```

## License
GPL-3.0-or-later. See [LICENSE](LICENSE). Moodle is licensed under GPL-3.0-or-later, and the business rules here are derived from its source code, so the same license applies.
