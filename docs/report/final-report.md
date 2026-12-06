# AI-assisted modernization of Moodle sub-functions: final report

| | |
|---|---|
| Project | Fig LMS: Moodle 5.3.1 sub-functions rebuilt in Java 21 / Spring Boot 3 / React, with AI assistance |
| Team | @sertugser, @efekanegeli2, @HasanBasriEngin, @ogithup, @SercanFurkan |
| Period | 2026-11-15 to 2026-12-06 |
| Status | **Draft for team review**, 2026-12-06. Numbers are those on `main` on 2026-12-06, after pull requests #58, #59 and #60. |
| Method | [docs/methodology](../methodology/README.md) |

## 1. Summary

Six sub-functions of Moodle 5.3.1 (identity and access, courses and enrolment, advising, assignments, grading, files) were rebuilt as a modular monolith in Java 21 with Spring Boot 3, PostgreSQL and a React interface. A new study planner module was added. The 44 preserved business rules give the same result as the running Moodle in 181 golden master scenarios, and two Moodle bugs (MDL-85503, MDL-87490) are fixed on purpose. All six performance and all eleven security KPIs meet their targets; three of five maintainability KPIs do. The Moodle data of the six modules migrates with a row-level check that finds every entity identical. Two parts of the brief are not done yet: the comparison of AI-assisted with manual development, and the collection of user needs (§9).

From the pilot, an eight-step modernization method with exit criteria, checklists and templates was written down ([methodology](../methodology/README.md)). Its central idea is that the running legacy system is the specification: every rule gets an ID before it is rebuilt and is accepted only when the old and new system give the same answer to the same input.

## 2. Objectives and scope

| Objective of the brief | Where it is answered |
|---|---|
| Rebuild defined Moodle sub-functions in a new architecture and language, with AI | §4 WBS-3, [ADR-0001](../adr/0001-language-and-architecture.md) |
| Add functions for current needs (automatic study plans) | §4 WBS-4, §7 |
| Evaluate with measurable quality criteria set before development | §6, [kpi.md](../srs/kpi.md) |
| Define a modernization method from the findings | [methodology](../methodology/README.md) |

**In scope:** Moodle 5.3.1 (`v5.3.1`), the flows of the six modules in [SRS §1.2](../srs/SRS.md#12-scope), two bug fixes, the study planner. **Out of scope:** the rest of Moodle (forums, quizzes, messaging, plugins).

## 3. Approach

The work followed the steps of the [process model](../methodology/README.md#2-process-flow): scope selection, legacy analysis, target architecture, AI-assisted development in vertical slices, data migration, functional verification, quality evaluation. The transition step was only rehearsed on the demo stack.

Requirements were written before code, as rows with an ID, type (preserved, bug fix, new), priority, the Moodle source and acceptance criteria ([SRS](../srs/SRS.md)). Every pull request was reviewed by another team member, and AI-assisted work was logged in [docs/ai-log](../ai-log/).

## 4. Results by work package

| WBS | Deliverable | Result | Evidence |
|---|---|---|---|
| 1 | Pinned version, reproducible environment, sample data | Moodle 5.3.1 in Docker with sample users, courses, assignments and grades; one command starts it | [infra/](../../infra/README.md) |
| 1 | Analysis of flows, data model, permissions, integrations | One requirement file and one design note per module | [srs/modules](../srs/modules/), [design/](../design/README.md) |
| 1 | SRS and KPIs | SRS v0.2; 26 KPIs with Moodle baselines measured 2026-11-22/23 | [SRS.md](../srs/SRS.md), [kpi.md](../srs/kpi.md) |
| 1 | User needs | **Not done** (§9) | |
| 2 | Language, technology, architecture with reasons | 4 ADRs: Java 21 + Spring Boot 3 modular monolith; one-way module dependencies and a separate files module; Timefold for the planner; React + Vite | [docs/adr](../adr/) |
| 2 | Traceability | Requirement → issue → code → test, for every requirement | [traceability.md](../srs/traceability.md) |
| 2 | Data and interface design | Per module | [design/](../design/README.md) |
| 2 | AI usage approach and expert checkpoints | Rules in CONTRIBUTING and the PR template; **no document of its own** (§9) | [CONTRIBUTING](../../CONTRIBUTING.md#ai-usage) |
| 2 | Methodology draft | Written after the pilot | [methodology](../methodology/README.md) |
| 3 | Rebuilt sub-functions with unit and integration tests | 6 modules; 208 backend tests; line coverage 86.4–94.4 % per module when measured (MAINT-05), at least 80 % enforced in CI | `backend/`, [ci.yml](../../.github/workflows/ci.yml) |
| 3 | Authorization and data integrity | Capability checks copied from Moodle's role archetypes and tested against them; unique keys and date checks in the database (REQ-CRS-09) | `CapabilityDefaultsTest`, V4 migration |
| 3 | Record of the AI contribution | 31 AI log entries | [ai-log](../ai-log/) |
| 3 | AI against manual development (effort, defects, rework) | **Not done** (§9) | |
| 4 | New functions | Study planner (REQ-PLN-01..10), course prerequisite check (MDL-22648), advisor approval, term credit limit | [planning.md](../srs/modules/planning.md), [advising.md](../srs/modules/advising.md) |
| 4 | Data migration | 20 entities identical in an independent row-level check; a second run changes nothing | [infra/migration](../../infra/migration/README.md) |
| 4 | Regression tests | CI runs backend, golden master, frontend unit and browser tests on every pull request | [ci.yml](../../.github/workflows/ci.yml) |
| 5 | Comparative tests on the same input | §5 | [tests/golden-master](../../tests/golden-master/README.md) |
| 6 | Performance, usability, security, maintainability | §6 | [docs/kpi](../kpi/) |
| 7 | Process model, checklists, templates, transferable elements | Written | [methodology](../methodology/README.md), [checklists](../methodology/checklists.md), [templates](../methodology/templates/README.md) |
| 7 | Final report | This document | |

## 5. Functional verification

Each preserved rule has four scenarios (normal, boundary, invalid input, unauthorized). The same input goes to the running Moodle and to the new system. Results are normalized (no ids, timestamps or markup; lists sorted; users and courses by name) and compared, together with the data each scenario changes and the access decision.

| | Scenarios | Result |
|---|---|---|
| Preserved rules (44) and the prerequisite check | 181 | same as Moodle |
| Bug fixes (MDL-85503, MDL-87490) | 2 | bug shown in Moodle, fixed result in the new system |
| **Total** | **183** | |

Moodle's snapshots are committed, so the suite also runs in CI without Moodle. The golden master found two defects in the new system before release: a grade report that failed with HTTP 500 for a course without a gradebook, and a capability that non-editing teachers should not have had. A review of the suite itself found 12 defects in the tests, 11 fixed, among them refusals that were matched by "any non-2xx", so that a crash could pass as a refusal ([AI log](../ai-log/2026-11-28-golden-master-rules.md)).

New functions are checked against their own acceptance criteria (for example `StudyPlannerTest`, `ApprovalAndCreditTest`), and twenty browser tests walk the demo flows and the other screens end to end (`frontend/e2e/`).

## 6. Quality evaluation

Baselines were measured on Moodle before development; the new system was measured with the same method, data and, for performance, the same machine and day.

| Area | KPIs | Met | Result |
|---|---|---|---|
| Performance | PERF-01…06 | 6 / 6 | p95 2.4 (login) to 13 times lower than Moodle on the same machine; under 20 concurrent users 21.5 ms against 150.8 ms, 0 % errors |
| Security | SEC-01…11 | 11 / 11 | Cross-course access, grading and enrolment rights match the role matrix; failed-login lockout and a 12-character password policy added (both off or weaker in Moodle by default) |
| Maintainability | MAINT-01…05 | 3 / 5 | Mean complexity 1.6–2.6 (Moodle 3.3–4.8), max 14 (Moodle 31–107), coverage 86–94 % (Moodle 24–60 %); **missed:** complex-function share 2.5–2.9 % in three modules (target ≤ 2 %), test/code ratio 0.28–0.61 (target ≥ 0.8) |
| Usability | USAB-01…04 | 5 flows within target, assisted runs | Assisted runs ([usability.md](../kpi/usability.md)): clicks 5, 2, 3, 4, 3 against targets 6, 2, 6, 5, 3 |

### Findings linked to changes

| Finding | Change behind it |
|---|---|
| Lower response times | A screen of the new system is cached static files plus JSON calls to the REST API; a Moodle page is server-rendered HTML ([performance.md](../kpi/performance.md#new-system-and-moodle-on-the-same-machine-2026-11-28)). The comparison therefore includes this architectural change, not only the language. The time was not broken down further. |
| Login is the closest result (99.9 against 240.8 ms) | Most of it is the bcrypt password check, slow on purpose |
| Lower complexity and higher coverage | Small modules with enforced boundaries; complexity ≤ 15 and coverage ≥ 80 % are CI rules from the start |
| Missed complex-function share | The rule checks follow Moodle's order of conditions (one branch per criterion type); splitting them would hide that order ([maintainability.md](../kpi/maintainability.md)) |
| Missed test/code ratio | The production code is short; tests reach 86–94 % of the lines with fewer lines than the code |
| Stronger login security | Lockout and password policy were chosen as targets in the SRS, not copied from Moodle's defaults |
| Fewer clicks and no page loads | Single-page interface; one "Add an assignment" button instead of Moodle's edit mode and activity chooser |

## 7. New functions

| Function | Requirements | Check |
|---|---|---|
| Course prerequisites before enrolment (Moodle gap MDL-22648) | REQ-ADV-09 | golden master, `PrerequisiteGoldenMasterTest` |
| Advisor approval for chosen courses | REQ-ADV-10 | `ApprovalAndCreditTest`, `e2e/new-screens.spec.ts`; screen `frontend/src/pages/Approvals.tsx` |
| Term credit limit, used by enrolment and the planner | REQ-ADV-11, REQ-PLN-03 | `ApprovalAndCreditTest`, `StudyPlannerTest` |
| Automatic study plan: prerequisites first, credit limit, offered term (hard); as few courses left out as possible (medium); preferred credits, spread hard courses, finish early (soft); same input gives the same plan | REQ-PLN-01..10 | `StudyPlannerTest`, `StudyPlannerCreditLimitTest` |

Added at the end of the project ([PR #58](https://github.com/sertugser/fig-lms/pull/58)): course announcements (REQ-CRS-11), the curriculum and past terms next to the plan (REQ-PLN-11), calendar, profile and settings pages, a Turkish interface, and screens for every function that had only an API (participants and teacher assignment, course settings with prerequisites and credits, gradebook setup, course completion, user and category management).

## 8. AI contribution

Claude Opus 5.5 and Claude Sonnet 5.5 (through Claude Code) did most of the logged work; some first-week entries used Codex (GPT-6 family) and the Copilot SDK, partly without an exact model version. AI was used for code reading, requirement drafts, code, tests, measurements and documents. The 31 log entries record the model, the context given, what was kept, changed or rejected, and the defects found in review. Examples from the logs:

- Golden master rules: 12 defects found in review of the AI-written tests, 11 fixed.
- Data migration: 6 defects found in review, all fixed, among them a verification that could not fail on the sample data.
- Frontend, demo, study planner, KPI measurement: 8, 10, 4 and 8 review defects.

**What the logs cannot show yet:** time spent is missing or estimated in most entries, and no sub-function was built without AI for comparison. The size of the AI's contribution in effort, defect rate and rework is therefore not measured (§9).

## 9. Limitations and open items

| Item | State | Owner |
|---|---|---|
| AI against manual development (person-months, defect rate, rework) | Not done: needs one sub-function built manually and logged the same way | Team |
| Collection of user needs | Not done: the SRS has stakeholders and user classes only | Team |
| AI usage approach and expert checkpoints as a document | Rules exist in CONTRIBUTING and the PR template only | Team |
| Time and review defects in the AI logs | Missing or estimated in most entries | Each entry's author |
| Usability measured by a person on the new interface | Only assisted (Playwright) runs; Moodle's human run of FLOW-05 was blocked at course discovery | @SercanFurkan |
| MAINT-03, MAINT-04 | Missed, reasons in §6 | @ogithup |
| Performance under stress | Throughput set by the 1 s think time; no test without think time | @efekanegeli2 |
| Data volume | Migration and golden master ran on sample data only | |
| Production cutover | Rehearsed only on the demo stack ([runbook template](../methodology/templates/cutover-runbook.md)) | |
| Password migration | Moodle's SHA-512 crypt hashes cannot be checked by the new system; migrated users must reset their password | |

## 10. Conclusion

The pilot shows that sub-functions of a large PHP system can be rebuilt in another language and architecture with AI assistance while keeping their rules, and that the keeping can be shown: 181 of 181 comparisons agree with the running Moodle, and the two intended differences are the bug fixes. The new system is faster, simpler by the complexity measures and better tested, but it misses two maintainability targets and its usability is measured only by assisted runs. The main question of the brief that remains open is how much the AI assistance saved compared with manual work. It can only be answered by the planned manual comparison.

## Appendix: deliverables

| Deliverable | Location |
|---|---|
| Pilot software | `backend/`, `frontend/`, one command: `./demo.sh` |
| Legacy environment | `infra/` |
| Requirements and traceability | `docs/srs/` |
| Architecture decisions and design | `docs/adr/`, `docs/design/` |
| Golden master test set | `tests/golden-master/` |
| Data migration | `infra/migration/` |
| KPI measurements | `docs/kpi/`, `docs/srs/kpi.md` |
| AI log | `docs/ai-log/` |
| Method, checklists, templates, literature | `docs/methodology/` |
| Presentations | `docs/presentation/` |
