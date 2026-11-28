# Design notes

One file per module with what the SRS deliberately leaves out: how the new system meets the requirements. The requirements themselves are in [`docs/srs/`](../srs/SRS.md); architecture decisions that affect more than one module are ADRs in [`docs/adr/`](../adr/).

| Module | File | Content |
|---|---|---|
| Identity & access | [identity.md](identity.md) | Decisions in the new system, Moodle data model |
| Courses & enrolment | [course.md](course.md) | Moodle data model, observations for the new system, first-week slide |
| Advising | [advising.md](advising.md) | Why Moodle has no course prerequisites (MDL-22648) and how the new system handles it, data model, observations, first-week slide |
| Assignments | [assignment.md](assignment.md) | Decisions in the new system, Moodle data model |
| Grading | [grading.md](grading.md) | Moodle data model, decisions in the new system |
| Files | [files.md](files.md) | Data model, REST and Java API |
| Study planner | [planning.md](planning.md) | Decisions in the new system |

A design note may change without changing a requirement. If a change here changes what the system does for a user, change the requirement in the SRS module file in the same PR.
