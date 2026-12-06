# Modernization methodology

A process for moving the sub-functions of a running legacy system to a new architecture and language, with AI assistance, while keeping its business rules and showing that they are kept. It was built and tested on Moodle 5.3.1 → Fig LMS (Java 21, Spring Boot 3, React), the project's WBS-7 deliverable.

| Document | Content |
|---|---|
| This file | The process model: steps, inputs, activities, responsibilities, outputs, exit criteria, and what transfers to other systems |
| [checklists.md](checklists.md) | Decision and control checklists for each step |
| [templates/](templates/) | Reusable document templates |
| [literature.md](literature.md) | Literature, existing tools and the originality of the method |
| [../report/final-report.md](../report/final-report.md) | The final project report, with the evidence from the Moodle pilot |

**Status:** draft for team review, 2026-12-06. Owners of the excluded parts are listed in [§6](#6-not-covered-yet).

## 1. Principles

1. **The running legacy system is the specification.** Rules come from the source code, the data, the documentation *and* scenarios on a running copy. Where they disagree, the running system wins, and the disagreement is recorded.
2. **Requirements before code.** Every rule gets an ID (`REQ-<MODULE>-<NN>`) and is classified as *preserved*, *bug fix* or *new* before it is rebuilt. Code, tests and AI log entries refer to that ID.
3. **Equivalence is shown, not assumed.** A preserved rule is done only when the same input gives the same result in the legacy system and the new one (golden master), including data changes and access decisions.
4. **Quality targets are set before development.** Each KPI has a legacy baseline and a target before the first line of new code, and is measured the same way on both systems.
5. **Small vertical slices.** One end-to-end flow at a time (API, rules, data, UI, tests), each reviewed and merged on its own.
6. **AI output is a draft.** Nothing generated is merged without a human review and passing tests; every AI-assisted change is logged ([ai-log](../ai-log/README.md)).
7. **Negative results are reported.** Missed targets, defects found in review and limits of a measurement are part of the result.

## 2. Process flow

```mermaid
flowchart LR
  S1[S1 Scope selection] --> S2[S2 Legacy analysis]
  S2 --> S3[S3 Target architecture]
  S3 --> S4[S4 AI-assisted development<br/>per vertical slice]
  S4 --> S6[S6 Functional verification]
  S6 -- rule differs --> S4
  S4 --> S5[S5 Data migration]
  S5 --> S6
  S6 --> S7[S7 Quality evaluation]
  S7 -- KPI missed --> S4
  S7 -- architecture limit --> S3
  S7 --> S8[S8 Transition]
  S2 -. new needs .-> N[New functions<br/>planned in S3, built in S4]
  N --> S4
```

S1–S3 run once, at the start, and are revised when a later step finds a gap. S4–S6 repeat for every slice; S5 starts when the data model of a module is stable. S7 runs on the integrated system, S8 at the end. In the pilot, S1–S3 took the first week (2026-11-15 to 11-24) and S4–S7 the next two weeks.

## 3. Roles

| Role | Responsible for | In the Moodle pilot |
|---|---|---|
| Customer | Brief, scope approval, acceptance of deliverables | Course instructor |
| Methodology owner | Process, SRS, traceability, integration of the steps | @sertugser |
| Module owner | Analysis, requirements, code and tests of one module; answers for its golden master scenarios | identity @HasanBasriEngin, course @efekanegeli2, assignment @SercanFurkan, grading @ogithup, advising, files and planner @sertugser |
| Reviewer | Approves every pull request; nobody approves their own ([CONTRIBUTING](../../CONTRIBUTING.md)) | Any other team member |
| KPI owner | Baseline, target and measurement of one quality area | Owner column of [kpi.md](../srs/kpi.md) |
| AI assistant | Drafts code, requirements, tests and documents. Holds no responsibility: its output belongs to the member who accepts it | Mostly Claude Opus 5.5 and Sonnet 5.5 through Claude Code; Codex (GPT-6 family) and the Copilot SDK in some first-week tasks ([ai-log](../ai-log/)) |

## 4. Steps

Each step lists what it needs, what is done, who does it, what it produces, and when the next step may start (exit criteria). "Evidence" points to the pilot's output for that step.

### S1. Scope selection

| | |
|---|---|
| **Inputs** | Customer brief; the legacy system's feature list, release history and bug tracker; team size and time |
| **Activities** | Pick one legacy version and revision. List candidate sub-functions with their dependencies. Choose a set that forms complete user flows and fits the time. Pick bugs to fix that touch those flows. Decide the new functions. Write down what is out of scope. |
| **Responsible** | Methodology owner, with the customer |
| **Outputs** | Version and revision pinned; scope table (module, flows, owner); out-of-scope list; first issue list |
| **Exit criteria** | Customer agrees to the scope; every module in scope has an owner; the legacy version runs reproducibly (see S2) |
| **Evidence** | Moodle 5.3.1 (`v5.3.1`), 6 modules + study planner, 2 Moodle bugs, out-of-scope list: [SRS §1.2](../srs/SRS.md#12-scope) |

### S2. Legacy analysis

| | |
|---|---|
| **Inputs** | Pinned legacy version; scope table |
| **Activities** | Build a reproducible environment (containers) with sample data. Per module, read the code paths, the data model, the permission checks and the integrations; run scenarios on the live system to confirm each rule. Reproduce the chosen bugs. Measure the legacy KPI baselines (S7 method). Record each rule as a requirement row with its legacy source and acceptance criteria. |
| **Responsible** | Module owners; KPI owners for the baselines |
| **Outputs** | Running legacy stack and sample data; one requirement file per module; bug reproductions; KPI baselines; data model notes |
| **Exit criteria** | Every rule in scope has an ID, a type and acceptance criteria that can be tested; every rule has a legacy source (file and line, or a reproduced scenario); KPI baselines measured |
| **Evidence** | [infra/](../../infra/README.md) (Docker Moodle, sample data), [srs/modules](../srs/modules/) (48 preserved rules, 2 bug fixes, 17 new), [bugs/](../bugs/), baselines in [kpi.md](../srs/kpi.md), [design/](../design/README.md) |

### S3. Target architecture

| | |
|---|---|
| **Inputs** | Requirements; KPI targets; team skills; evidence on AI performance by language |
| **Activities** | Choose language, frameworks, database and architecture style, with the options considered and the reasons (ADR). Cut modules along the legacy's functional boundaries and fix their allowed dependencies. Design the data model and the API of each module. Define traceability: requirement → code → test. Set the CI quality gates (coverage, complexity, module boundaries). |
| **Responsible** | Methodology owner; module owners review |
| **Outputs** | ADRs; module and dependency rules enforced by a test; design notes per module; traceability table; CI pipeline |
| **Exit criteria** | ADRs accepted by the team; a skeleton that builds, runs and passes CI; every requirement has a planned home (module, class) |
| **Evidence** | [ADR-0001](../adr/0001-language-and-architecture.md) (Java 21 + Spring Boot 3, modular monolith), [ADR-0002](../adr/0002-module-dependencies-and-files.md), [ADR-0003](../adr/0003-study-planner-timefold.md), [ADR-0004](../adr/0004-frontend-react-vite.md); `ModularityTest`; [traceability.md](../srs/traceability.md); [ci.yml](../../.github/workflows/ci.yml) |

### S4. AI-assisted development, per vertical slice

| | |
|---|---|
| **Inputs** | Requirement rows of the slice; legacy source of the rules; design notes; the existing code |
| **Activities** | Give the AI the requirement rows, the legacy source and the target code as context. Let it draft the code and the tests. The module owner reviews, corrects and runs the tests. Open a pull request with the AI section filled in; a teammate reviews it. Log model, context, outcome, changes and time. |
| **Responsible** | Module owner (author); a second member (reviewer) |
| **Outputs** | Merged code with unit and integration tests; AI log entry; traceability row updated |
| **Exit criteria** | Tests pass in CI (coverage ≥ 80 % per module, no method above complexity 15, module boundaries kept); review approved; the slice's golden master scenarios are written (S6) |
| **Evidence** | `backend/src/main/java/com/figlms/<module>` with its unit and integration tests; [ai-log](../ai-log/) (31 entries); PR history |

### S5. Data migration

| | |
|---|---|
| **Inputs** | Legacy schema and data; new schema (migrations); requirements on data integrity |
| **Activities** | Map every legacy table and column to the new model, or record why it is left out. Write an idempotent import (a second run changes nothing). Write an independent verification that fingerprints every row on both sides with its own queries. Run the golden master on the migrated data. |
| **Responsible** | Migration owner; module owners review the mapping of their module |
| **Outputs** | Mapping document; import tool; verification tool; run report |
| **Exit criteria** | Every entity identical in the verification; a second run changes nothing; golden master passes on migrated data |
| **Evidence** | [infra/migration](../../infra/migration/README.md), [MAPPING.md](../../infra/migration/MAPPING.md): 20 entities identical, second run no changes, golden master 5/5 on migrated data |

### S6. Functional verification

| | |
|---|---|
| **Inputs** | Requirement rows; both systems running with the same data |
| **Activities** | For each preserved rule, write four scenarios: normal, boundary, invalid input, unauthorized. Send the same input to both systems and compare the normalized results, including data changes and access decisions. For bug fixes, show the bug in the legacy system and the fix in the new one. For new functions, test the acceptance criteria. Run everything in CI against saved legacy snapshots. |
| **Responsible** | Module owners; an independent reviewer checks that each scenario can fail |
| **Outputs** | Golden master suite, legacy snapshots, a summary per run; acceptance tests of the new functions; end-to-end browser tests |
| **Exit criteria** | Every preserved rule same as legacy in all four scenarios; every bug fix shows the fixed result; every new function meets its acceptance criteria; a scenario that cannot fail is treated as a defect |
| **Evidence** | [tests/golden-master](../../tests/golden-master/README.md): 199 scenarios, 197 same as Moodle, 2 bugs fixed on purpose; `frontend/e2e` |

### S7. Quality evaluation

| | |
|---|---|
| **Inputs** | KPI definitions with baselines and targets (set in S2); the integrated new system |
| **Activities** | Measure each KPI on the new system with the same method, machine and data as the baseline. Compare with the target; link each improvement or regression to the architectural or implementation change behind it; report misses and the limits of each measurement. |
| **Responsible** | KPI owners |
| **Outputs** | Measurement scripts and raw results; KPI table with legacy, target and new values; discussion of causes and limits |
| **Exit criteria** | Every KPI measured, or the reason it is not; every miss has a cause and a decision (fix, accept, re-scope) |
| **Evidence** | [kpi.md](../srs/kpi.md), [docs/kpi](../kpi/): performance and security met; maintainability 3 of 5 met (MAINT-03, MAINT-04 missed); usability measured with assisted runs ([usability.md](../kpi/usability.md)) |

### S8. Transition to the new system

| | |
|---|---|
| **Inputs** | Verified new system; migration tools; KPI results |
| **Activities** | Rehearse the cutover on a copy: freeze the legacy data, migrate, verify, run the golden master and smoke tests on the result, switch users. Prepare the rollback (legacy stays read-only until acceptance). Train users on changed flows. |
| **Responsible** | Methodology owner, migration owner, customer (go/no-go) |
| **Outputs** | Cutover runbook ([template](templates/cutover-runbook.md)); rehearsal report; go/no-go decision |
| **Exit criteria** | Rehearsal passes every check of the runbook; customer gives "go" |
| **Evidence** | Rehearsed only as a demo: `./demo.sh migrate` and `./reset.sh` run migration and verification on the demo stack. A production cutover is outside the pilot. |

## 5. What transfers to other systems

| Element | Transfers as is | Needs more validation | Specific to the Moodle pilot |
|---|---|---|---|
| Step order S1–S8, exit criteria, checklists | ✓ | | |
| Requirement IDs typed preserved / bug fix / new, with the legacy source | ✓ | | |
| Golden master with four scenarios per rule against the **running** legacy system | ✓ when the legacy system can be run and called (API, UI or database) | Systems that cannot be run in a container, or whose results depend on time or external services, need fixed clocks and stubs | Moodle's REST web services and the PHP runner inside the container |
| Normalizing results (no ids, no timestamps, sorted lists) | ✓ | | The field choices for Moodle's answers |
| KPI families (maintainability, security, performance, usability) with legacy baseline first | ✓ | Thresholds must be set again per system | The concrete targets (for example p95 ≤ 40 ms) |
| Idempotent migration plus an independent row-level verification | ✓ | Large data volumes: the fingerprint check was run on sample data only | The 20 Moodle entities and their mapping |
| Modular monolith with enforced module boundaries | ✓ for systems of similar size | Larger systems may need service boundaries; not tested | Spring Modulith |
| AI-assisted development with logging and mandatory review | ✓ | The size of the AI's contribution: effort and defect comparison with manual work is not done yet (§6) | Model versions used |
| Capability matrix copied from the legacy role definitions | ✓ for role-based systems | Systems with attribute- or policy-based access control | Moodle archetypes and capabilities |

## 6. Not covered yet

These parts of the brief are open and owned by the team, not by this document:

- **AI against manual development** (effort in person-months, defect rate, rework) on selected sub-functions: no sub-function was built manually for comparison. The [AI log](../ai-log/) has the AI side; many entries still miss time and review defects.
- **Collecting user needs** from end users (survey or interviews): the SRS has stakeholders and user classes only.
- **AI usage approach and expert checkpoints** as a document of its own: today a few rules in [CONTRIBUTING](../../CONTRIBUTING.md#ai-usage) and the PR template.

## 7. Problems met in the pilot, and the rule they led to

| Problem | Rule added to the method |
|---|---|
| Golden master refusals counted any non-2xx answer, so a crash passed as "refused" | Compare the exact refusal (status and error code); review that each scenario can fail ([checklists](checklists.md#s6-functional-verification)) |
| Migration verification compared sets, not multisets, and could not fail on sample data that already matched | Verify with independent queries; test the verifier by reverting a fix and seeing it fail |
| Two defects in the new system (500 on a course without grade book, wrong capability for non-editing teachers) were found only by the golden master | Copy the legacy permission matrix into a test (`CapabilityDefaultsTest`) |
| Human usability run blocked at course discovery in Moodle | Record assisted and human runs separately; never mix their numbers |
| AI log entries left "pending" for time and defects | Fill the log in the same pull request; the reviewer checks it |
| Maintainability targets MAINT-03 and MAINT-04 missed | Put the KPI in CI from the start when it can be measured automatically (as was done for MAINT-02 and MAINT-05) |
