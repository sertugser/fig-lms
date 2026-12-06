# Design notes: Study planner

Implementation decisions, data model and background for the `planning` module. The requirements themselves are in [the SRS module file](../srs/modules/planning.md); this file explains how the new system meets them and may change without changing a requirement.

## Decisions in the new system
- **Courses in progress are planned again.** The planner does not guess whether the student will pass a course they are enrolled in; only completed courses are left out. student1 and student2 are enrolled in CS201 now, so their plans still contain CS201.
- **The curriculum is its own table.** Moodle has no curriculum. The three sample courses are linked to the course module by id; the other seven exist only in `pln_course`, because creating them as real courses would change the course lists the golden master compares with Moodle.
- **Advisor approval is not a planning rule.** REQ-ADV-10 decides about one enrolment; the plan only says which term a course belongs in.
