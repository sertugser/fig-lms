# Steps

Each step: what goes in, what is done, what comes out, when it is finished.

## S1. Scope selection
- **In:** the brief, the legacy feature list and bug tracker, the people and time available.
- **Do:** pin one legacy version. List candidate functions with their dependencies. Choose complete user flows, not fragments. Pick the bugs to fix and the new functions. Name what is out. Ask which qualities matter (speed, security, maintainability, usability).
- **Out:** `scope.md`: version, flows with an owner each, out-of-scope list, quality goals.
- **Finished:** the person agreed. **→ G1**

## S2. Legacy analysis
- **In:** the pinned version and the scope.
- **Do:** make the legacy start with one command and sample data. For each module read entry points, data, permission checks and integrations ([template](../templates/module-analysis.md)). Confirm each rule by calling the running system: read code *and* watch behaviour. Where code, documents and behaviour disagree, the running system says what is true today; a person says what should be true. Reproduce the bugs. Measure the KPI baselines ([template](../templates/kpi-definition.md)).
- **Out:** `rules.md` ([row](../templates/requirement-row.md)), `kpis.md` with baselines, bug reproductions.
- **Finished:** every rule has an ID, a legacy source, a proposed type and testable criteria; baselines are measured. **→ G2**

## S3. Target architecture
- **In:** decided rules, baselines, team skills.
- **Do:** compare at least two options and write down what gets harder with the chosen one ([ADR](../templates/adr.md)). Cut modules along the legacy's functional boundaries, fix allowed dependencies, enforce them with a test. Set KPI targets. Put coverage, complexity and boundary checks into CI.
- **Out:** `adr/`, KPI targets, a skeleton that builds, starts and passes CI, a home for every rule.
- **Finished:** decision accepted. **→ G3**

## S4. AI-assisted development, per slice
- **In:** the slice's rule rows, the legacy source of those rules, the surrounding new code.
- **Do:** write the comparison for the slice first and see it fail, then the code. One end-to-end flow per slice, small enough for one review. AI output is a draft: the author reads it all and runs the tests, another person reviews.
- **Out:** reviewed code with tests; an [AI log](../templates/ai-log.md) row with time and review defects.
- **Finished:** CI green, review approved, the slice's scenarios pass (S6).

## S5. Data migration
- **In:** legacy schema and data, the new schema.
- **Do:** map every table and column, or say why it is left out ([template](../templates/migration-mapping.md)). Only read from the legacy. Make the import repeatable: a second run changes nothing. Verify with separate queries, not with the import's code. Run the golden master on the migrated data. Check early what cannot move, such as password hashes the new system cannot verify.
- **Out:** `migration.md`, the import, the verification, a run report.
- **Finished:** every row identical, second run unchanged, golden master green on migrated data.

## S6. Functional verification
See [golden-master.md](golden-master.md) and the [scenario template](../templates/golden-master-scenario.md).
- **Finished:** every preserved rule is the same in all four scenarios, every bug fix shows its fix, every new rule meets its criteria.

## S7. Quality evaluation
- **Do:** measure each KPI on the new system with the method, machine and data of the baseline. Link each change to its cause. Give every miss a decision: fix, accept with a reason, re-scope.
- **Out:** `kpis.md` with baseline, target, new value, met or missed, limits.

## S8. Transition
- **Do:** rehearse on a copy with the [runbook](../templates/cutover-runbook.md): freeze, migrate, verify, golden master, smoke tests, switch, and the way back.
- **Finished:** the rehearsal passed every check. **→ G4**
