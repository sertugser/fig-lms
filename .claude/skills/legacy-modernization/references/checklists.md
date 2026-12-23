# Decision and control checklists

One list per step in [steps.md](steps.md). A step is done when every box of its list is ticked or the exception is written down with a reason. Copy the list into the issue or pull request of the step.

## S1. Scope selection

**Decision: is a sub-function in scope?**
- [ ] It is part of a complete user flow (a user can start and finish a task without leaving the scope).
- [ ] Its dependencies are in scope too, or can be replaced by a stub that the golden master can still call.
- [ ] It can be called on the running legacy system (API, UI or database), so equivalence can be shown.
- [ ] It fits the time: one owner can analyse, rebuild and verify it within the plan.
- [ ] There is a reason to rebuild it (business value, a bug to fix, a quality target to reach).

**Control**
- [ ] One legacy version and source revision is pinned (tag or commit).
- [ ] Every module in scope has an owner.
- [ ] Out-of-scope features are listed by name.
- [ ] Bugs to fix are chosen from the legacy tracker and linked.
- [ ] New functions are listed with their reason.

## S2. Legacy analysis

**Decision: what happens to each legacy rule?**

| The rule … | Type | Next |
|---|---|---|
| works as intended and users rely on it | preserved | four golden master scenarios |
| is wrong, and a bug report or a reproduction shows it | bug fix | scenario that shows the bug in the legacy system and the fix in the new one |
| does not exist yet but is needed | new | acceptance criteria of its own |
| exists but is outside the scope or obsolete | dropped | write it in the out-of-scope list |

**Control**
- [ ] The legacy system runs from one command, with sample data that covers every rule in scope.
- [ ] Each rule has an ID, a type, a priority, a legacy source (file and line, or a reproduced scenario) and testable acceptance criteria ([template](../templates/requirement-row.md)).
- [ ] The rule was confirmed on the running system, not only read in the code.
- [ ] Permission checks of each flow are listed (who may, who may not).
- [ ] The tables and columns each module reads and writes are listed ([template](../templates/module-analysis.md)).
- [ ] Bugs to fix are reproduced, with the steps written down.
- [ ] KPI baselines are measured on the legacy system before development starts ([template](../templates/kpi-definition.md)).

## S3. Target architecture

**Decision: language, framework and architecture style ([ADR template](../templates/adr.md))**
- [ ] At least two options were compared.
- [ ] The comparison uses evidence (team skills, ecosystem, AI performance in that language, licence, hosting), not taste.
- [ ] The decision says what gets harder because of it (consequences).

**Control**
- [ ] Modules follow the legacy's functional boundaries; their allowed dependencies are written and checked by a test that fails the build.
- [ ] Every requirement has a planned home (module, and class or endpoint).
- [ ] Traceability requirement → code → test exists, even with empty cells.
- [ ] CI runs the build, the tests and the quality gates that can be automated (coverage, complexity, module boundaries).
- [ ] A skeleton of the new system builds, starts and passes CI.

## S4. AI-assisted development (one slice)

- [ ] The slice is one end-to-end flow, small enough for one review.
- [ ] The AI got the requirement rows, the legacy source of the rules and the relevant new code as context.
- [ ] The author ran the tests and read every generated line before opening the pull request.
- [ ] The pull request names the requirement IDs and fills in the AI section of the template.
- [ ] Unit and integration tests cover the acceptance criteria; coverage and complexity gates pass.
- [ ] Permission checks are tested for allowed and refused callers.
- [ ] A teammate approved the pull request; nobody approved their own.
- [ ] The AI log entry is complete: model and version, context, outcome, changes, **time** and **review defects** ([template](../templates/ai-log.md)).
- [ ] The traceability row is filled in.

## S5. Data migration

- [ ] Every legacy table and column in scope is mapped, or listed as left out with a reason ([template](../templates/migration-mapping.md)).
- [ ] Natural keys are used to match rows; duplicates in the legacy data are handled on purpose.
- [ ] A second run of the import changes nothing.
- [ ] The verification uses its own queries, not the import's code, and compares multisets (it fails on missing, extra and changed rows).
- [ ] The verification was shown to fail: a fix was reverted and the check went red.
- [ ] The golden master passes on the migrated data.

## S6. Functional verification

**For each preserved rule**
- [ ] Four scenarios: normal, boundary, invalid input, unauthorized ([template](../templates/golden-master-scenario.md)).
- [ ] Both systems get the same input and the same data.
- [ ] Results are normalized the same way on both sides (no ids, no timestamps, sorted lists, no markup).
- [ ] Data changes and access decisions are compared, not only the response body.
- [ ] A refusal is compared by status and error code; a crash never counts as a refusal.
- [ ] The scenario can fail: someone checked it by breaking the rule or by reading the comparison.

**For bug fixes and new functions**
- [ ] A bug fix scenario shows the bug on the legacy system and the fixed result on the new one.
- [ ] Each new function has tests for every acceptance criterion.

**For the run**
- [ ] Legacy snapshots are committed, so CI runs without the legacy system.
- [ ] One command runs everything and writes a summary.

## S7. Quality evaluation

- [ ] Each KPI is measured with the same method, machine, data and day for both systems.
- [ ] Raw results and the scripts that produced them are committed.
- [ ] Each value is compared with its target and marked met or missed.
- [ ] Each improvement and each regression is linked to the change that caused it.
- [ ] Each miss has a decision: fix, accept with a reason, or re-scope.
- [ ] Limits of each measurement are written down (assisted instead of human, sample data size, one machine).

## S8. Transition (go/no-go)

- [ ] The cutover was rehearsed on a copy, with the [runbook](../templates/cutover-runbook.md).
- [ ] Data freeze, migration, verification, golden master and smoke tests passed in the rehearsal.
- [ ] Rollback was rehearsed: the legacy system can take over again within the agreed time.
- [ ] Users of changed flows were informed or trained.
- [ ] Open defects are listed and accepted by the customer.
- [ ] The customer gave "go" in writing.
