# Module: Study planner (`REQ-PLN`)

| Owner | Issue | Moodle version | Status |
|---|---|---|---|
| @sertugser | — | none (new module) | Implemented |

**Scope:** a term-by-term study plan of the curriculum courses a student still has to take, built from course prerequisites (`REQ-ADV-09`), the term credit limit (`REQ-ADV-11`), the terms in which each course is taught and the student's preferences. Moodle has no equivalent; `admin/tool/lp` and `competency` (learning plans) only list competencies to reach and do not schedule courses, see [maintainability KPIs](../../kpi/maintainability.md).

The teacher's brief asks for "a curriculum, course work, constraints and constraints that would be good to have". The planner keeps them apart as score levels of Timefold Solver ([ADR-0003](../../adr/0003-study-planner-timefold.md)):

| Level | Meaning | Requirements |
|---|---|---|
| Hard | A rule that makes the plan invalid. A returned plan never breaks one. | REQ-PLN-02, 03, 04 |
| Medium | Leave as few courses as possible out of the plan. | REQ-PLN-05 |
| Soft | "Nice to have": the plan is valid either way, but better with fewer penalties. | REQ-PLN-06, 07, 08 |

**Sample curriculum** (Flyway V10, `pln_course` and `pln_prerequisite`): 10 courses, 54 credits. CS101, CS201 and MATH101 are the sample courses of the course module, so their completion comes from the advising module; the others exist only in the curriculum.

| Code | Title | Credits | Taught | Difficulty | Needs |
|---|---|---|---|---|---|
| CS101 | Introduction to Programming | 6 | both terms | light | – |
| MATH101 | Discrete Mathematics | 5 | both terms | light | – |
| CS201 | Data Structures | 6 | both terms | normal | CS101 |
| MATH201 | Linear Algebra | 5 | both terms | normal | MATH101 |
| CS210 | Databases | 5 | spring | normal | CS101 |
| CS220 | Computer Architecture | 5 | autumn | normal | CS101 |
| CS202 | Algorithms | 6 | spring | hard | CS201, MATH101 |
| CS310 | Software Engineering | 5 | autumn | normal | CS201, CS210 |
| CS320 | Computer Networks | 5 | spring | normal | CS220 |
| CS301 | Operating Systems | 6 | autumn | hard | CS202, CS220 |

Requirement row format follows [SRS.md §3.2](../SRS.md#32-requirement-row).

## Requirements

| ID | Type | Priority | Description | Moodle source | Acceptance criteria | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-PLN-01 | new | Must | **Plan request.** `GET /api/planning/students/{username}/plan?terms=N` returns a plan for the next N terms (default 4, allowed 1 to 8): each term with its courses and credits, the courses left out with a reason, the courses already completed, the score and warnings about preferences that could not be met. A course is "completed" when the advising module says the course is complete (REQ-ADV-05); courses the student is enrolled in but has not completed are planned again. | none | 1. student3 (CS101 failed, 40 < 50): 4 terms from 2027-SPRING, all 10 courses, CS101 in the first term and CS201 in the second. 2. student1 (CS101 passed): CS101 listed as completed and not planned, CS201 in the first term. 3. terms=0 or 9 → 400 `INVALID_TERMS`. 4. Unknown student → 404. (`StudyPlannerTest`) | @sertugser |
| REQ-PLN-02 | new | Must | **Prerequisites first (hard).** Every prerequisite the student has not completed is planned in an earlier term than the course that needs it. A course whose prerequisite is not in the plan is not planned either. | none (Moodle: no prerequisites, MDL-22648) | 1. In every returned plan each open prerequisite is in an earlier term (checked on the plan, not on the score). 2. terms=2: CS301 is left out because CS202 is not in the plan (`PREREQUISITE_NOT_PLANNED`). | @sertugser |
| REQ-PLN-03 | new | Must | **Term credit limit (hard).** The credits of one term are at most the term credit limit of REQ-ADV-11 (`fig.advising.term-credit-limit`, default 30), the same limit that enrolment uses. | none | 1. Default: no term over 30. 2. Limit 11: no term over 11 and the courses that do not fit are listed with a reason (`StudyPlannerCreditLimitTest`). | @sertugser |
| REQ-PLN-04 | new | Must | **Offered term (hard).** A course is planned only in a term in which it is taught: autumn (FALL, September to January), spring (SPRING, February to June) or both. The first planned term is the first term that starts after today; a running term is never planned. | none | 1. No autumn-only course in a spring term and no spring-only course in an autumn term. 2. On 27 Nov 2026 and 10 Jan 2027 the plan starts in 2027-SPRING; on 1 Mar 2027 and 15 Jul 2027 in 2027-FALL. | @sertugser |
| REQ-PLN-05 | new | Must | **As few courses left out as possible (medium).** A course is left out only when the hard rules leave no term for it. Each left-out course has a reason: `PREREQUISITE_NOT_PLANNED` (a prerequisite is left out too), `NO_TERM_LEFT` (the plan ends before a term in which it is taught after its prerequisites) or `CREDIT_LIMIT` (every possible term is full). | none | 1. terms=2 for student3: CS202 `NO_TERM_LEFT`, CS301 `PREREQUISITE_NOT_PLANNED`. 2. With 4 or more terms starting in spring nothing is left out (a plan starting in autumn needs 5 for CS301). 3. With 8 terms every course appears exactly once. | @sertugser |
| REQ-PLN-06 | new | Should | **Preferred credits per term (soft).** A student may set the most credits they want per term (`PUT /api/planning/students/{username}/preferences {maxCreditsPerTerm}`, 1 to the term credit limit, `null` clears). Each credit above it costs 10 soft points; a term over it is listed in `warnings`. | none | 1. student3, 6 terms: without a preference a term has more than 11 credits; with 11 every term has at most 11 and all 10 courses are planned. 2. A preference of 6 cannot be met in 4 terms: all courses are still planned and `warnings` lists the terms over it. 3. 31 → 400 `INVALID_PREFERENCE`. | @sertugser |
| REQ-PLN-07 | new | Could | **Spread hard courses (soft).** Each hard course beyond the first in one term costs 20 soft points. | none | 1. Two hard courses in one term are penalised once, in different terms not at all (constraint test). 2. With 6 terms no term of student3's plan has two hard courses and there are no warnings. | @sertugser |
| REQ-PLN-08 | new | Could | **Finish early (soft).** Each course costs as many soft points as the number of its term (0 for the first), so the plan takes courses as soon as the other rules allow. | none | 1. With 8 terms, where nothing forces it, MATH101 is in the first term. 2. A course one term later costs one more point (constraint test). | @sertugser |
| REQ-PLN-09 | new | Should | **Same input, same plan.** The solver runs in Timefold's `REPRODUCIBLE` mode with a fixed random seed and stops after 400 steps without improvement or 20,000 evaluated moves, whichever comes first, so the result does not depend on the machine's speed. A 10-second time limit only guards against a much larger curriculum. | none | 1. Two calls with the same data return the same plan. 2. Every sample plan is ready in about a second. | @sertugser |
| REQ-PLN-10 | new | Must | **Who may see and change a plan.** The plan and the preferences may be read by the student, their advisor (REQ-ADV-10) and the site administrator. Only the student and the site administrator may change the preferences. Everyone else gets 403 `FORBIDDEN`, and a caller without login 401. | none | 1. teacher1 (advisor of the sample students) and admin may read student3's plan; student4 and teacher2 get 403. 2. teacher1 may not change student3's preferences (403). 3. Without login → 401. | @sertugser |
| REQ-PLN-11 | new | Should | **The curriculum next to the plan.** `GET /api/planning/students/{username}/curriculum` lists every course of the curriculum with its credits, the terms it is taught in, its prerequisites and its state for the student: `COMPLETED` (course completion, REQ-ADV-05), `IN_PROGRESS` (an active enrolment, not completed) or `NOT_TAKEN`. For a completed or running course it also gives the term of the course (from its start date) and the course total when the course shows grades. It sums the credits of the curriculum, the completed ones and the running ones. The same callers as REQ-PLN-10. The plan page shows the completed and current terms, the plan, and the whole curriculum with the planned term of each course. | none: Moodle has no curriculum | 1. student1: 10 courses, 54 credits, 6 completed (CS101, 2026 autumn, total 85), 6 in progress (CS201). 2. CS301 is not taken, taught in autumn, needs CS202 and CS220. 3. teacher1 (advisor) and admin may read student4's curriculum; student2 gets 403 for student1's; without login 401. (`StudentCurriculumTest`, `e2e/new-screens.spec.ts`) | @sertugser |

## Design notes

Implementation decisions, the data model and background analysis for this module are kept apart from the requirements, in [docs/design/planning.md](../../design/planning.md).
