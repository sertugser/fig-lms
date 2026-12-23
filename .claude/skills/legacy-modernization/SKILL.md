---
name: legacy-modernization
description: Use when rewriting, porting, migrating or replacing an existing system (another language, framework, architecture or database) while its business rules have to survive, including one module of it, a "just convert this to X" request, or a rewrite that is already under way without a rule list or a comparison with the old system.
---

# Legacy modernization

Code is the cheap part of a rewrite. The expensive part is deciding what the old system's behaviour should become, and showing that the new one has it. **The running legacy system is the specification; people decide which of its rules to keep; evidence shows they were kept.**

## What you need first

1. The legacy source, pinned to one version.
2. A legacy copy that runs and can be called (API, UI or database), with sample data.
3. Someone who can decide about scope and rules.

Without 2, say so before anything else: equivalence cannot be shown, only argued from the code. Ask whether a copy can be made to run, or whether recorded traffic or database dumps exist.

## The four gates

At a gate, write the decision down, ask for it, and **end your turn**. The work behind the gate starts after a person answers.

| Gate | After | The person decides | Not started before it |
|---|---|---|---|
| G1 Scope | S1 | what is in, what is out, which version, which quality goals matter | rule extraction for the new system |
| G2 Rules | S2 | the type of every rule: preserved, bug fix, new, dropped | any code of the new system |
| G3 Architecture | S3 | language, structure, module boundaries, KPI targets | feature code |
| G4 Go-live | S8 | go or no-go | switching users |

An answer that is already in the request counts ("move it to Go, invoicing only" settles part of G1 and G3). Say which gate it settles and ask only for the rest. Urgency is not an answer: "the demo is tomorrow" tells you to ask sooner and to ask for less.

**If no one can answer now:** finish everything on this side of the gate, record the gate as `waiting` with your proposal, and stop.

## Steps

| | Step | Leaves behind (in `modernization/`) |
|---|---|---|
| S1 | Scope selection | `scope.md` |
| S2 | Legacy analysis: run it, extract rules, reproduce bugs, **measure KPI baselines** | `rules.md`, `kpis.md` |
| S3 | Target architecture | `adr/`, a skeleton that builds and passes CI |
| S4 | Development, one end-to-end slice at a time | code, tests, `ai-log.md` |
| S5 | Data migration | `migration.md`, import tool, separate verification tool |
| S6 | Functional verification (golden master), per slice | `golden-master/` with saved legacy answers |
| S7 | Quality evaluation: same KPIs, same method | new values in `kpis.md` |
| S8 | Transition: rehearse, then go/no-go | `cutover.md` |

S4 to S6 repeat for every slice. A differing rule goes back to S4, a missed KPI to S4 or S3.

Keep `modernization/gates.md` current: one line per gate (`open`, `waiting`, `approved` with who, when and their words). Read it first when you resume.

**Read before you start a step:** its section in [references/steps.md](references/steps.md) and its list in [references/checklists.md](references/checklists.md). Before writing comparisons: [references/golden-master.md](references/golden-master.md). Templates are in `templates/`.

**Size it.** For one small module the files can be a few lines each. Shorten the documents; keep the gates, the rule list and the comparison.

## The rule list is the centre

One row per rule, before any new code:

| ID | Rule (observable behaviour) | Legacy source | Confirmed by running | Documented as | Proposed type | Decision |
|---|---|---|---|---|---|---|
| REQ-INV-04 | A discount above 30 % is accepted from every clerk | `invoice.c: apply_disc()` | yes: clerk entered 45 %, saved | "above 30 % needs a manager" | bug fix (access control) | *G2* |

- Code and documentation disagree, or a rule looks wrong: this is the row the person most needs to see. Put those first when you ask at G2, each with what the code does, what the document says, and your proposal.
- `Decision` is filled in by a person. "Same as the old code" is a decision too, and it is theirs.
- Code, tests, commits and log entries name the ID.

## What you may claim

| You want to say | You need |
|---|---|
| "The rule is preserved" | four scenarios (normal, boundary, invalid, unauthorized) with the same normalized answer from both systems, and the comparison seen to fail once |
| "The bug is fixed" | one scenario that shows it on the legacy system and the fix on the new one |
| "It is better / faster / safer" | the KPI measured on both systems with the same method, and the baseline taken before development |
| "The data is moved" | an independent check of every row, and a second run that changes nothing |
| "It is ready" | a review by a person other than the author, and G4 |

Report misses and the limits of each measurement next to the successes.

## Rationalizations

| Thought | Reality |
|---|---|
| "The request is clear, I'll keep the rules as they are and list the odd ones at the end" | By then the odd ones, security holes included, are built in. Ask at G2, before the code. |
| "I'll copy the code's behaviour, that is the neutral choice" | It decides that every bug stays. The person chooses that, per rule. |
| "It is due tomorrow, no time for a gate" | A gate is one message. Building the wrong rule and undoing it costs more. |
| "My comparison runs against the live legacy, that is enough" | The legacy will be switched off. Save its answers so the comparison outlives it. |
| "Performance is not the point here, skip the baseline" | It cannot be measured after the legacy is gone. Measure now or have the person drop it at G1. |
| "All comparisons pass, so it is ready" | They cover the scenarios you wrote. Review and go-live belong to a person. |

Common mistakes seen in practice, each with its rule: [references/pitfalls.md](references/pitfalls.md).
