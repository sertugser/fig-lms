---
status: proposed
date: 2026-11-28
decision-makers: project team
---

# ADR-0003: Study planner with Timefold Solver 1.x

## Context and Problem Statement

The teacher's brief adds one module that Moodle does not have: an automatic study plan built from "a curriculum, course work, constraints and constraints that would be good to have". The planner has to put each open curriculum course into a term so that prerequisites come first, no term goes over the credit limit, and courses are only planned in terms in which they are taught. On top of that it should follow the student's wishes where it can, without ever breaking a rule for them.

How should the planner find such a plan, and how does it fit the module structure of ADR-0001 and ADR-0002?

## Decision Drivers

* The difference between "must" and "nice to have" in the brief should be visible in the code, not hidden in one number.
* The same input must give the same plan (tests, golden demo).
* A plan for one student must come back within a second or two on a laptop.
* The library must run on Java 21 and Spring Boot 3.5 (ADR-0001, `backend/pom.xml`).

## Considered Options

* Timefold Solver 1.35.0 (constraint solver, open source, Apache 2.0)
* A hand-written greedy algorithm (topological order, fill each term up to the limit)
* An integer programming solver (Google OR-Tools CP-SAT)

## Decision Outcome

Chosen option: "Timefold Solver 1.35.0", because its score levels map one-to-one onto the brief: hard constraints are the rules that make a plan invalid (REQ-PLN-02..04), a medium level keeps as many courses in the plan as possible (REQ-PLN-05), and soft constraints are the preferences (REQ-PLN-06..08). Each constraint is one method in `StudyPlanConstraints`, named after its requirement, so a reviewer can check them one by one.

* **Version.** Timefold 1.35.0 is built against Spring Boot 3.5.16, the version in `backend/pom.xml`. Timefold 2.x needs Spring Boot 4, so it is not used. Only `timefold-solver-core` is used (no Spring Boot starter): the planner builds its `SolverFactory` itself, so the configuration is in one place and visible in code.
* **Model.** A `PlannedCourse` (planning entity) gets a `TermSlot` (planning value) or none (`allowsUnassigned`), which is how a course is left out of a plan that is too short. `StudyPlan` is the solution with a `HardMediumSoftScore`.
* **Same input, same plan.** `EnvironmentMode.REPRODUCIBLE`, random seed 0 and count-based stops (400 steps without improvement, or 20,000 evaluated moves; the move limit is checked for every move, so it also ends a search that no longer completes steps). A 10-second time limit is only a safety net.
* **Module boundaries.** `planning` uses `identity.api` (the student), `advising.api.CompletionService` (completed courses), `advising.api.CreditPolicy` (the same term credit limit as enrolment, REQ-ADV-11) and `advising.api.AdvisorDirectory` (who may see a plan). No other module depends on `planning`, so there is no cycle (`ModularityTest`).

### Consequences

* Good, because adding a rule is adding one method, and the score tells which level a problem belongs to.
* Good, because the result is checked independently: the tests verify every hard rule on the returned plan itself, not on the solver's score.
* Bad, because the library adds about 5 MB to the application and its search is not a proof of optimality: the plan is the best one found, not necessarily the best possible. For 10 courses and up to 8 terms this has no visible effect.
* Bad, because the team has to learn the constraint stream API to change a rule.

### Confirmation

`StudyPlannerTest` and `StudyPlannerCreditLimitTest` check each REQ-PLN acceptance criterion; `ModularityTest` checks the module boundaries.

## Pros and Cons of the Options

### Timefold Solver 1.35.0

* Good, because hard, medium and soft constraints are a built-in concept.
* Good, because it runs inside the application, without a separate service.
* Bad, because it is one more library to keep up to date.

### Hand-written greedy algorithm

* Good, because it has no dependency and is easy to read.
* Bad, because preferences turn into special cases inside the loop, and a greedy order can leave a course out that a different order would have fitted.

### Google OR-Tools CP-SAT

* Good, because it proves optimality.
* Bad, because it needs native libraries per platform and a mathematical model that is harder for the team to review than one method per rule.
