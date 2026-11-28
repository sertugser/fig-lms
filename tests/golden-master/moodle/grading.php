<?php
// Grading (REQ-GRD-01..08, docs/srs/modules/grading.md). The new system's side is GradingRulesGoldenMasterTest.
// Like docs/srs/modules/grading/verify_rules.php: manual items A, B, C out of 0..100 in the course's top category.

defined('MOODLE_INTERNAL') || die();

require_once($CFG->libdir . '/gradelib.php');

/**
 * A course with one student and manual items in the top category: $weights = name => weight (aggregationcoef),
 * $grades = name => grade of the student (missing = empty).
 */
function fig_gradebook(string $shortname, array $weights, array $grades): array {
    $course = fig_course($shortname);
    $student = fig_user('gmstudent');
    fig_enrol($student, $course);
    $category = grade_category::fetch_course_category($course->id);
    $items = [];
    foreach ($weights as $name => $weight) {
        $item = new grade_item(['courseid' => $course->id, 'categoryid' => $category->id, 'itemtype' => 'manual',
            'itemname' => 'Item ' . $name, 'gradetype' => GRADE_TYPE_VALUE, 'grademin' => 0, 'grademax' => 100,
            'aggregationcoef' => $weight], false);
        $item->insert();
        $items[$name] = $item;
    }
    foreach ($grades as $name => $grade) {
        $items[$name]->update_final_grade($student->id, $grade, 'golden');
    }
    return ['course' => $course, 'student' => $student, 'category' => $category, 'items' => $items];
}

/**
 * The new system lets a teacher set both limit rules. Moodle's default install forces "keep highest" to 0 for every
 * category (grade_keephigh_flag = 1, so the field is not even shown); the REQ-GRD-04 scenarios lift that, as a site
 * administrator can.
 */
function fig_limit_rules_like_new_system(): void {
    set_config('grade_keephigh_flag', 0);
    set_config('grade_droplow_flag', 0);
}

function fig_aggregate(array $g, int $aggregation, int $onlygraded = 1, int $droplow = 0, int $keephigh = 0): void {
    $g['category']->aggregation = $aggregation;
    $g['category']->aggregateonlygraded = $onlygraded;
    $g['category']->droplow = $droplow;
    $g['category']->keephigh = $keephigh;
    $g['category']->update();
}

/** The student's course total, as Moodle calculates it (null = empty). */
function fig_total(array $g): ?float {
    grade_regrade_final_grades($g['course']->id);
    $item = grade_item::fetch_course_item($g['course']->id);
    $grade = grade_grade::fetch(['itemid' => $item->id, 'userid' => $g['student']->id]);
    return $grade && $grade->finalgrade !== null ? round((float) $grade->finalgrade, 2) : null;
}

/** The stored grade of the student for item $name. */
function fig_stored(array $g, string $name): ?float {
    $grade = grade_grade::fetch(['itemid' => $g['items'][$name]->id, 'userid' => $g['student']->id]);
    return $grade && $grade->finalgrade !== null ? (float) $grade->finalgrade : null;
}

/**
 * The user report web service (gradereport_user_get_grade_items) called as $viewer for $subject (0 = all users):
 * item name => grade the viewer sees (null = no grade shown), or the error code.
 */
function fig_user_report(stdClass $viewer, array $g, int $subject): array {
    global $COURSE, $SITE;
    $COURSE = $SITE; // validate_context() keeps the course in $COURSE; reset it so changed settings are read again.
    fig_as($viewer);
    try {
        $result = \gradereport_user\external\user::get_grade_items($g['course']->id, $subject);
    } catch (moodle_exception $e) {
        return ['error' => $e->errorcode];
    }
    $items = [];
    foreach ($result['usergrades'][0]['gradeitems'] as $item) {
        if ($item['itemtype'] === 'manual') {
            $items[$item['itemname']] = isset($item['graderaw']) && $item['graderaw'] !== null ? (float) $item['graderaw'] : null;
        }
    }
    ksort($items);
    return ['items' => $items];
}

function fig_can(string $capability, stdClass $user, stdClass $course): bool {
    return has_capability($capability, context_course::instance($course->id), $user);
}

/** A user with $role in $course (or in another course when $elsewhere). */
function fig_staff(string $role, stdClass $course, bool $elsewhere = false): stdClass {
    $u = fig_user('gm' . $role);
    fig_enrol($u, $elsewhere ? fig_course('GMOTHER') : $course, $role);
    return $u;
}

return [
    // REQ-GRD-01 aggregation method
    fig_scenario('REQ-GRD-01', 'normal', 'Mean of grades of A=80 and B=40 is 60', function() {
        $g = fig_gradebook('GMAGG1', ['A' => 1, 'B' => 1], ['A' => 80, 'B' => 40]);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN);
        return ['total' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-01', 'boundary', 'Median, lowest and highest of 80, 40 and 70', function() {
        $g = fig_gradebook('GMAGG2', ['A' => 1, 'B' => 1, 'C' => 1], ['A' => 80, 'B' => 40, 'C' => 70]);
        $out = [];
        foreach (['median' => GRADE_AGGREGATE_MEDIAN, 'min' => GRADE_AGGREGATE_MIN, 'max' => GRADE_AGGREGATE_MAX] as $k => $a) {
            fig_aggregate($g, $a);
            $out[$k] = fig_total($g);
        }
        return $out;
    }),
    fig_scenario('REQ-GRD-01', 'invalid', 'Grades in another course do not count for this course', function() {
        $g = fig_gradebook('GMAGG3', ['A' => 1], []);
        $other = fig_course('GMAGG3B');
        fig_enrol($g['student'], $other);
        $item = new grade_item(['courseid' => $other->id, 'categoryid' => grade_category::fetch_course_category($other->id)->id,
            'itemtype' => 'manual', 'itemname' => 'Elsewhere', 'gradetype' => GRADE_TYPE_VALUE, 'grademin' => 0,
            'grademax' => 100], false);
        $item->insert();
        $item->update_final_grade($g['student']->id, 90, 'golden');
        fig_aggregate($g, GRADE_AGGREGATE_MEAN);
        return ['total' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-01', 'unauthorized', 'A student may not change the aggregation (moodle/grade:manage)', function() {
        $g = fig_gradebook('GMAGG4', ['A' => 1], []);
        return ['allowed' => fig_can('moodle/grade:manage', $g['student'], $g['course'])];
    }),

    // REQ-GRD-02 weighted mean
    fig_scenario('REQ-GRD-02', 'normal', 'Weighted mean of A=80 (weight 1) and B=40 (weight 3) is 50', function() {
        $g = fig_gradebook('GMWGT1', ['A' => 1, 'B' => 3], ['A' => 80, 'B' => 40]);
        fig_aggregate($g, GRADE_AGGREGATE_WEIGHTED_MEAN);
        return ['total' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-02', 'boundary', 'An item with weight 0 is ignored', function() {
        $g = fig_gradebook('GMWGT2', ['A' => 1, 'B' => 0], ['A' => 80, 'B' => 40]);
        fig_aggregate($g, GRADE_AGGREGATE_WEIGHTED_MEAN);
        return ['total' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-02', 'invalid', 'When all weights are 0 the total is empty', function() {
        $g = fig_gradebook('GMWGT3', ['A' => 0, 'B' => 0], ['A' => 80, 'B' => 40]);
        fig_aggregate($g, GRADE_AGGREGATE_WEIGHTED_MEAN);
        return ['total' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-02', 'unauthorized', 'A student may not change the weight of an item', function() {
        $g = fig_gradebook('GMWGT4', ['A' => 1], []);
        return ['allowed' => fig_can('moodle/grade:manage', $g['student'], $g['course'])];
    }),

    // REQ-GRD-03 empty grades
    fig_scenario('REQ-GRD-03', 'normal', 'Mean of A=80, B=40, C empty, empty grades excluded: 60', function() {
        $g = fig_gradebook('GMEMP1', ['A' => 1, 'B' => 1, 'C' => 1], ['A' => 80, 'B' => 40]);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 1);
        return ['total' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-03', 'boundary', 'The same with empty grades counted as 0: 40 (weighted mean: 33.33)', function() {
        $g = fig_gradebook('GMEMP2', ['A' => 1, 'B' => 3, 'C' => 2], ['A' => 80, 'B' => 40]);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 0);
        $mean = fig_total($g);
        fig_aggregate($g, GRADE_AGGREGATE_WEIGHTED_MEAN, 0);
        return ['mean' => $mean, 'weightedMean' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-03', 'invalid', 'A student without any grade has an empty total, with either setting', function() {
        $g = fig_gradebook('GMEMP3', ['A' => 1, 'B' => 1], []);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 1);
        $excluded = fig_total($g);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 0);
        return ['emptyExcluded' => $excluded, 'emptyCounted' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-03', 'unauthorized', 'A student may not change "exclude empty grades"', function() {
        $g = fig_gradebook('GMEMP4', ['A' => 1], []);
        return ['allowed' => fig_can('moodle/grade:manage', $g['student'], $g['course'])];
    }),

    // REQ-GRD-04 drop lowest / keep highest
    fig_scenario('REQ-GRD-04', 'normal', 'Mean with drop lowest 1 of 80 and 40 (C empty, excluded): 80', function() {
        fig_limit_rules_like_new_system();
        $g = fig_gradebook('GMDROP1', ['A' => 1, 'B' => 1, 'C' => 1], ['A' => 80, 'B' => 40]);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 1, 1);
        $excluded = fig_total($g);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 0, 1);
        return ['emptyExcluded' => $excluded, 'emptyCounted' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-04', 'boundary', 'Drop lowest together with keep highest: keep highest is reset to 0', function() {
        fig_limit_rules_like_new_system();
        $g = fig_gradebook('GMDROP2', ['A' => 1, 'B' => 1, 'C' => 1], ['A' => 80, 'B' => 40, 'C' => 70]);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 1, 1, 2);
        $reloaded = grade_category::fetch(['id' => $g['category']->id]);
        return ['dropLow' => (int) $reloaded->droplow, 'keepHigh' => (int) $reloaded->keephigh, 'total' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-04', 'invalid', 'Dropping more grades than there are, and keeping highest 1', function() {
        fig_limit_rules_like_new_system();
        $g = fig_gradebook('GMDROP3', ['A' => 1, 'B' => 1], ['A' => 80, 'B' => 40]);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 1, 3);
        $dropall = fig_total($g);
        fig_aggregate($g, GRADE_AGGREGATE_MEAN, 1, 0, 1);
        return ['dropMoreThanThereAre' => $dropall, 'keepHighest1' => fig_total($g)];
    }),
    fig_scenario('REQ-GRD-04', 'unauthorized', 'A student may not set drop lowest', function() {
        $g = fig_gradebook('GMDROP4', ['A' => 1], []);
        return ['allowed' => fig_can('moodle/grade:manage', $g['student'], $g['course'])];
    }),

    // REQ-GRD-05 grade limits
    fig_scenario('REQ-GRD-05', 'normal', 'A grade inside the range is stored as given', function() {
        $g = fig_gradebook('GMLIM1', ['A' => 1], ['A' => 75.5]);
        return ['stored' => fig_stored($g, 'A')];
    }),
    fig_scenario('REQ-GRD-05', 'boundary', 'The maximum is kept, 150 for a maximum of 100 is stored as 100', function() {
        $g = fig_gradebook('GMLIM2', ['A' => 1, 'B' => 1], ['A' => 100, 'B' => 150]);
        return ['atMaximum' => fig_stored($g, 'A'), 'aboveMaximum' => fig_stored($g, 'B')];
    }),
    fig_scenario('REQ-GRD-05', 'invalid', '-5 for a minimum of 0 is stored as 0', function() {
        $g = fig_gradebook('GMLIM3', ['A' => 1], ['A' => -5]);
        return ['stored' => fig_stored($g, 'A')];
    }),
    fig_scenario('REQ-GRD-05', 'unauthorized', 'A student may not enter grades (moodle/grade:edit)', function() {
        $g = fig_gradebook('GMLIM4', ['A' => 1], []);
        return ['allowed' => fig_can('moodle/grade:edit', $g['student'], $g['course'])];
    }),

    // REQ-GRD-06 students see only their own grades
    fig_scenario('REQ-GRD-06', 'normal', 'A student reads their own grades', function() {
        $g = fig_gradebook('GMOWN1', ['A' => 1, 'B' => 1, 'C' => 1], ['A' => 80, 'B' => 40]);
        return fig_user_report($g['student'], $g, $g['student']->id);
    }),
    fig_scenario('REQ-GRD-06', 'boundary', '"Show gradebook to students" off: the student may not read their own grades', function() {
        global $DB;
        $g = fig_gradebook('GMOWN2', ['A' => 1], ['A' => 80]);
        $DB->set_field('course', 'showgrades', 0, ['id' => $g['course']->id]);
        return fig_user_report($g['student'], $g, $g['student']->id);
    }),
    fig_scenario('REQ-GRD-06', 'invalid', 'A student asks for the grades of another student', function() {
        $g = fig_gradebook('GMOWN3', ['A' => 1], ['A' => 80]);
        $other = fig_user('gmother');
        fig_enrol($other, $g['course']);
        return fig_user_report($other, $g, $g['student']->id);
    }),
    fig_scenario('REQ-GRD-06', 'unauthorized', 'A student asks for the grades of all students of the course', function() {
        $g = fig_gradebook('GMOWN4', ['A' => 1], ['A' => 80]);
        return fig_user_report($g['student'], $g, 0);
    }),

    // REQ-GRD-07 hidden grades
    fig_scenario('REQ-GRD-07', 'normal', 'A hidden item is not shown to the student', function() {
        $g = fig_gradebook('GMHID1', ['A' => 1, 'B' => 1], ['A' => 80, 'B' => 40]);
        $g['items']['B']->set_hidden(1);
        $report = fig_user_report($g['student'], $g, $g['student']->id);
        return ['seesA' => ($report['items']['Item A'] ?? null) !== null, 'seesB' => ($report['items']['Item B'] ?? null) !== null];
    }),
    fig_scenario('REQ-GRD-07', 'boundary', 'A teacher with moodle/grade:viewhidden still sees the hidden item', function() {
        $g = fig_gradebook('GMHID2', ['A' => 1, 'B' => 1], ['A' => 80, 'B' => 40]);
        $g['items']['B']->set_hidden(1);
        $teacher = fig_staff('teacher', $g['course']);
        $report = fig_user_report($teacher, $g, $g['student']->id);
        return ['seesB' => ($report['items']['Item B'] ?? null) !== null];
    }),
    fig_scenario('REQ-GRD-07', 'invalid', 'A single hidden grade is not shown, the item stays', function() {
        $g = fig_gradebook('GMHID3', ['A' => 1, 'B' => 1], ['A' => 80, 'B' => 40]);
        $grade = grade_grade::fetch(['itemid' => $g['items']['B']->id, 'userid' => $g['student']->id]);
        $grade->set_hidden(1);
        $report = fig_user_report($g['student'], $g, $g['student']->id);
        return ['seesA' => ($report['items']['Item A'] ?? null) !== null, 'seesB' => ($report['items']['Item B'] ?? null) !== null];
    }),
    fig_scenario('REQ-GRD-07', 'unauthorized', 'A student may not hide or show items (moodle/grade:hide)', function() {
        $g = fig_gradebook('GMHID4', ['A' => 1], []);
        return ['allowed' => fig_can('moodle/grade:hide', $g['student'], $g['course'])];
    }),

    // REQ-GRD-08 only staff change and see everything
    fig_scenario('REQ-GRD-08', 'normal', 'A non-editing teacher sees all grades but may not edit them in the gradebook', function() {
        $g = fig_gradebook('GMSTAFF1', ['A' => 1], []);
        $t = fig_staff('teacher', $g['course']);
        return ['edit' => fig_can('moodle/grade:edit', $t, $g['course']), 'viewAll' => fig_can('moodle/grade:viewall', $t, $g['course'])];
    }),
    fig_scenario('REQ-GRD-08', 'boundary', 'Editing teacher and manager may edit and see all grades', function() {
        $g = fig_gradebook('GMSTAFF2', ['A' => 1], []);
        $out = [];
        foreach (['editingteacher', 'manager'] as $role) {
            $u = fig_staff($role, $g['course']);
            $out[$role] = ['edit' => fig_can('moodle/grade:edit', $u, $g['course']),
                'viewAll' => fig_can('moodle/grade:viewall', $u, $g['course'])];
        }
        return $out;
    }),
    fig_scenario('REQ-GRD-08', 'invalid', 'A teacher of another course may do neither here', function() {
        $g = fig_gradebook('GMSTAFF3', ['A' => 1], []);
        $t = fig_staff('editingteacher', $g['course'], true);
        return ['edit' => fig_can('moodle/grade:edit', $t, $g['course']), 'viewAll' => fig_can('moodle/grade:viewall', $t, $g['course'])];
    }),
    fig_scenario('REQ-GRD-08', 'unauthorized', 'A student may do neither', function() {
        $g = fig_gradebook('GMSTAFF4', ['A' => 1], []);
        return ['edit' => fig_can('moodle/grade:edit', $g['student'], $g['course']),
            'viewAll' => fig_can('moodle/grade:viewall', $g['student'], $g['course'])];
    }),
];
