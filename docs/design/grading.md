# Design notes: Grading

Implementation decisions, data model and background for the `grading` module. The requirements themselves are in [the SRS module file](../srs/modules/grading.md); this file explains how the new system meets them and may change without changing a requirement.

## Data model

Table and column names are from Moodle 5.3.1 [`lib/db/install.xml`](https://github.com/moodle/moodle/blob/v5.3.1/public/lib/db/install.xml#L1997).

| Table | Key columns | Purpose |
|---|---|---|
| `grade_categories` | `id`, `courseid`, `parent`, `depth`, `path`, `fullname`, `aggregation`, `keephigh`, `droplow`, `aggregateonlygraded`, `aggregateoutcomes`, `hidden` | A group of grade items with one aggregation method; categories form a tree per course. The course itself has a root category. |
| `grade_items` | `id`, `courseid`, `categoryid`, `itemname`, `itemtype` (`course`, `category`, `mod`, `manual`), `itemmodule`, `iteminstance`, `itemnumber`, `gradetype`, `grademax`, `grademin`, `gradepass`, `aggregationcoef` (weight / extra credit flag), `aggregationcoef2`, `weightoverride`, `hidden`, `locked`, `needsupdate` | A gradable column: an activity grade, a manual item, or the total of a category or course. `needsupdate` marks totals that must be recalculated. |
| `grade_grades` | `id`, `itemid`, `userid`, `rawgrade`, `rawgrademax`, `rawgrademin`, `finalgrade`, `hidden`, `locked`, `overridden`, `excluded`, `feedback`, `aggregationstatus`, `aggregationweight` | One user's grade for one item: the raw grade from the activity, the final grade after limits and aggregation, and flags that hide, lock or override it. |

Relations: `grade_items.categoryid → grade_categories.id`, `grade_grades.itemid → grade_items.id`, `grade_grades.userid → user.id`. The total of a category is a `grade_items` row of type `category` that belongs to that category.

## Decisions in the new system

- **Hidden items and totals (REQ-GRD-07).** The new system follows the HTML user report default, not the web service: when a student's course total contains a hidden item or a hidden grade, the student's report leaves the total out (`totalHidden: true`). Teachers with `moodle/grade:viewhidden` see the total. This settles the G14 difference noted below.
- **Aggregation methods (REQ-GRD-01).** Mean, weighted mean, median, minimum and maximum are implemented. The site default is *Mean of grades* (`fig.grading.default-aggregation`). *Natural* (sum of grades, Moodle's default since 2.8) is not implemented yet, because its weight adjustment rules are not part of REQ-GRD-01..08; mode, simple weighted mean and mean with extra credits are not implemented either.
- **Totals are computed when read.** Category and course totals are calculated from the stored grades on every report (`GradeCalculator`), so there is no `needsupdate` flag and no stored total that can go stale.
- **Activity grades are changed in the activity.** The gradebook refuses to edit a grade of an activity item (`GRADE_IN_ACTIVITY`); activities push their grades through `GradebookService.pushGrade()` as Moodle activities call `grade_update()`.
