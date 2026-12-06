# Frontend

The new system's user interface: React 18, Vite and TypeScript, no UI library ([ADR-0004](../docs/adr/0004-frontend-react-vite.md)). It talks only to the backend's REST API under `/api`, on the same origin: in development Vite forwards `/api` to the backend, in Docker nginx does (`nginx.conf`). The browser logs in with `POST /api/identity/login` and keeps the session cookie; requests that change data send the `XSRF-TOKEN` cookie back as `X-XSRF-TOKEN` (`src/api.ts`).

```
src/api.ts            fetch wrapper (CSRF, error body {"error", "message"}) and the shapes of the answers
src/capabilities.ts   what the user may do in a course (GET /api/course/courses/{c}/access), to show or hide buttons
src/i18n.tsx          the interface language (English or Turkish), t() and the backend error codes in Turkish
src/locales/          en.ts and tr.ts: every text of the interface, with the same keys
src/pages/            one file per page
e2e/demo.spec.ts      the final demo, step by step, in Chromium
e2e/new-screens.spec.ts  announcements, advisor approval, calendar, profile, settings, the Turkish interface, course and user management
```

| Page | Path | Demo step / flow | Requirements |
|---|---|---|---|
| Log in | `/login` | 1 (lockout) | REQ-IDN-01, -06 |
| My courses (latest announcements, waiting approvals) | `/` | | REQ-CRS-05, -11, REQ-ADV-10 |
| Course categories (admin: add a course) | `/categories` | 8 (browsing off) | REQ-CRS-04, -10 |
| Participants: enrol users, assign teachers, suspend | `/courses/{c}/participants` | | REQ-CRS-05, -07, REQ-IDN-05 |
| Course settings: every course setting, prerequisites, credits, advisor approval, self enrolment | `/courses/{c}/settings` | | REQ-ADV-09..11, REQ-CRS-08, -12..15 |
| Add a course (site administrator): Moodle's course settings form | `/admin/courses/new` | | REQ-CRS-01..03, -12..15 |
| Course sections on the course page; edit, hide, add, delete | `/courses/{c}` | | REQ-CRS-13 |
| Groups and their members | `/courses/{c}/groups` | | REQ-CRS-14 |
| Users: list, add, suspend (site administrator) | `/admin/users` | | REQ-IDN-01, -07 |
| Manage categories: add, move, delete (site administrator) | `/admin/categories` | | REQ-CRS-04 |
| Edit an assignment | `/assignments/{id}/edit` | | REQ-ASG-01, -05..07 |
| One student: own dates, extension, lock, another attempt | on `/assignments/{id}/submissions/{user}` | | REQ-ASG-01, -03, -06 |
| Gradebook setup: categories, items, weights, one student's grade | `/courses/{c}/gradebook` | | REQ-GRD-01..08 |
| Course completion: criteria (course settings), report, mark complete, self completion | `/courses/{c}/completion` | | REQ-ADV-05 |
| Course, enrolment options, approval request, announcements | `/courses/{c}` | 6, FLOW-05 | REQ-CRS-03, -08, -11, REQ-ADV-09, -10 |
| Add an assignment | `/courses/{c}/assignments/new` | 2, FLOW-03 | REQ-ASG-01, -05..07 |
| Assignment (student) | `/assignments/{id}` | 3, FLOW-01 | REQ-ASG-01..05, REQ-FIL |
| Assignment (teacher) and one submission | `/assignments/{id}`, `/assignments/{id}/submissions/{user}` | 4, 5, 7, FLOW-04 | REQ-ASG-06..08, REQ-FIL-05 |
| Grades | `/courses/{c}/grades` | 5, FLOW-02 | REQ-GRD-06..08 |
| My study plan (past terms, plan, whole curriculum) | `/plan` | 9 | REQ-PLN, REQ-PLN-11 |
| Calendar (due dates and cut-offs by month) | `/calendar` | | REQ-ASG-02 |
| Advisor approvals (to decide, own requests, decided) | `/approvals` | | REQ-ADV-10 |
| Profile | `/profile` | | REQ-IDN-01, -02 |
| Settings (language, appearance, credits per term, password) | `/settings` | | REQ-IDN-07, REQ-PLN-06 |

**Language.** The interface is in English or Turkish (Settings or the appearance panel; saved in the browser, and a Turkish browser starts in Turkish). Backend error codes the UI knows are shown in Turkish; other backend messages stay in English. The unit tests run in English (`src/test-setup.ts`).

The UI has no rules of its own: it shows what the API answers, including its error code (for example `PREREQUISITES_MISSING`), and the backend checks every call.

## Run
Node.js 22 and a running backend with the sample data (see the main README):
```bash
npm ci
FIG_BACKEND_URL=http://localhost:8080 npm run dev     # http://localhost:5173
npm test                                             # unit tests (Vitest)
npm run build                                        # type check + production build in dist/
```
In Docker: `docker compose -f infra/docker-compose.yml up -d fig-frontend` serves it on http://localhost:8081 (`FIG_PORT`).

## Browser tests
`e2e/demo.spec.ts` walks the demo of the final presentation on the new system, only through the screens: lockout (1), a teacher adds an assignment (2), a late submission (3), revert to draft keeps the same attempt and its file (4, MDL-87490), a grade of 40 opens a new attempt and shows in the student's grades (5), enrolment refused for a missing prerequisite (6), self-enrolment (FLOW-05), another student's file is not found (7) and the study plan (9). Step 8 needs the backend with `FIG_COURSE_BROWSE_ALL_COURSES=false` and is checked by `tests/golden-master` (`BugFixGoldenMasterTest`).

```bash
FIG_BACKEND_URL=http://localhost:8080 SAMPLE_USER_PASSWORD=... npm run e2e                       # builds and starts vite preview
E2E_BASE_URL=http://localhost:8081 FIG_BACKEND_URL=http://localhost:8081 SAMPLE_USER_PASSWORD=... npm run e2e   # against Docker
```
The tests change data (they lock `student5`, enrol `student1` in MATH101, turn self-enrolment on in CS201 and MATH101), so run them on a fresh database. CI does, in the `frontend` job.
