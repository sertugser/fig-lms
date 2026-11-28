<?php
// Advising: access restrictions and course completion (REQ-ADV-01..08, docs/srs/modules/advising.md).
// The new system's side is AdvisingRulesGoldenMasterTest.
//
// Every restriction scenario has an assignment P (out of 100, grade to pass 50, complete when graded) and four
// students: s85 and s72 passed P, s40 failed it, snone has no grade. The restricted item R is a second assignment.

defined('MOODLE_INTERNAL') || die();

require_once($CFG->libdir . '/gradelib.php');
require_once($CFG->libdir . '/completionlib.php');
require_once($CFG->dirroot . '/completion/criteria/completion_criteria_self.php');
require_once($CFG->dirroot . '/completion/criteria/completion_criteria_course.php');
require_once($CFG->dirroot . '/completion/criteria/completion_criteria_role.php');

function fig_assign(stdClass $course, string $name, array $settings = []): stdClass {
    return fig_gen()->create_module('assign', ['course' => $course->id, 'name' => $name, 'grade' => 100] + $settings);
}

/** Course, P and the four students, graded on P. */
function fig_restriction_setup(string $shortname): array {
    $course = fig_course($shortname);
    $p = fig_assign($course, 'Golden P', ['completion' => COMPLETION_TRACKING_AUTOMATIC, 'completionusegrade' => 1,
        'completionpassgrade' => 1, 'gradepass' => 50]);
    $students = [];
    foreach (['s85' => 85, 's72' => 72, 's40' => 40, 'snone' => null] as $name => $grade) {
        $u = fig_user('gm' . $name);
        fig_enrol($u, $course);
        if ($grade !== null) {
            grade_update('mod/assign', $course->id, 'mod', 'assign', $p->id, 0, ['userid' => $u->id, 'rawgrade' => $grade]);
        }
        $students[$name] = $u;
    }
    $item = grade_item::fetch(['courseid' => $course->id, 'itemtype' => 'mod', 'itemmodule' => 'assign', 'iteminstance' => $p->id]);
    return ['course' => $course, 'p' => $p, 'pitem' => $item, 'students' => $students];
}

/** Restriction trees in Moodle's JSON, with P's ids filled in: {P} = P's cmid, {PITEM} = P's grade item. */
function fig_tree(array $s, string $json): string {
    return str_replace(['"{P}"', '"{PITEM}"'], [$s['p']->cmid, $s['pitem']->id], $json);
}

/** The restricted item R with $tree (a JSON string). Returns R, or ['rejected' => true] if Moodle refuses the tree. */
function fig_restricted(array $s, string $tree) {
    try {
        new \core_availability\tree(json_decode($tree));
    } catch (coding_exception $e) {
        return ['rejected' => true];
    }
    return fig_assign($s['course'], 'Golden R', ['availability' => $tree]);
}

/** What $user gets for R: may open it, is it on the course page, and the restriction text. */
function fig_view(stdClass $user, stdClass $course, stdClass $r): array {
    $cm = get_fast_modinfo($course->id, $user->id)->get_cm($r->cmid);
    $info = $cm->availableinfo ? \core_availability\info::format_info($cm->availableinfo, $course) : '';
    $text = trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags(str_replace('<li', ' <li', $info)))));
    return ['open' => $cm->uservisible, 'shown' => $cm->is_visible_on_course_page(), 'text' => $text];
}

/** May each named student open R? */
function fig_open(array $s, stdClass $r, array $names): array {
    $out = [];
    foreach ($names as $name) {
        $out[$name] = fig_view($s['students'][$name], $s['course'], $r)['open'];
    }
    return $out;
}

/** $user opens R by its id (course/view and mod/assign/view.php call require_login($course, false, $cm)). */
function fig_open_directly(stdClass $user, stdClass $course, stdClass $r): array {
    fig_as($user);
    try {
        require_login($course, false, get_fast_modinfo($course->id, $user->id)->get_cm($r->cmid), false, true);
        return ['opened' => true];
    } catch (moodle_exception $e) {
        return ['opened' => false];
    }
}

function fig_completion_course(string $shortname, array $criteria, int $overall = COMPLETION_AGGREGATION_ALL): stdClass {
    global $DB;
    $course = fig_course($shortname);
    foreach ($criteria as $type => $value) {
        $data = (object) ['id' => $course->id];
        if ($type === 'self') {
            $data->criteria_self = 1;
            (new completion_criteria_self())->update_config($data);
        } else if ($type === 'course') {
            $data->criteria_course = [$value->id];
            (new completion_criteria_course())->update_config($data);
        } else if ($type === 'role') {
            $data->criteria_role = [$DB->get_field('role', 'id', ['shortname' => $value]) => 1];
            (new completion_criteria_role())->update_config($data);
        }
    }
    $aggregation = new completion_aggregation(['course' => $course->id, 'criteriatype' => null]);
    $aggregation->setMethod($overall);
    $aggregation->save();
    return $course;
}

/**
 * Runs Moodle's completion cron (criteria reviews and aggregation), as the moodle-cron container would a minute later.
 * aggregate_completions() only takes rows marked before the second it starts, so the marks are moved into the past.
 */
function fig_completion_cron(): void {
    global $DB;
    // Three runs: one completes A, the next marks the "completion of A" criterion of B, the last aggregates B.
    for ($run = 0; $run < 3; $run++) {
        $DB->execute('UPDATE {course_completions} SET reaggregate = 1 WHERE reaggregate > 0');
        (new \core\task\completion_regular_task())->execute();
    }
}

function fig_course_complete(stdClass $course, stdClass $user): bool {
    return (new completion_info(get_course($course->id)))->is_course_complete($user->id);
}

/** $user marks themself complete in $course (self completion). */
function fig_self_complete(stdClass $user, stdClass $course): void {
    fig_as($user);
    \core_completion_external::mark_course_self_completed($course->id);
    \core\session\manager::set_user(get_admin());
}

return [
    // REQ-ADV-01 restriction tree
    fig_scenario('REQ-ADV-01', 'normal', 'AND(P complete, from yesterday): passed yes, failed no', function() {
        $s = fig_restriction_setup('GMTREE1');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true,true],"c":[{"type":"completion","cm":"{P}","e":1},'
            . '{"type":"date","d":">=","t":' . (time() - DAYSECS) . '}]}'));
        return fig_open($s, $r, ['s85', 's40']);
    }),
    fig_scenario('REQ-ADV-01', 'boundary', 'OR(grade >= 80, P incomplete) and NOT(P complete)', function() {
        $s = fig_restriction_setup('GMTREE2');
        $or = fig_restricted($s, fig_tree($s, '{"op":"|","show":true,"c":[{"type":"grade","id":"{PITEM}","min":80},'
            . '{"type":"completion","cm":"{P}","e":0}]}'));
        $not = fig_restricted($s, fig_tree($s, '{"op":"!&","show":true,"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        return ['or' => fig_open($s, $or, ['s85', 's72', 's40']), 'notComplete' => fig_open($s, $not, ['s85', 'snone'])];
    }),
    fig_scenario('REQ-ADV-01', 'invalid', 'An unknown operator (xor) is refused', function() {
        $s = fig_restriction_setup('GMTREE3');
        $r = fig_restricted($s, '{"op":"xor","show":true,"c":[]}');
        return ['rejected' => is_array($r)];
    }),
    fig_scenario('REQ-ADV-01', 'unauthorized', 'A student who does not meet the restriction cannot open R by its id', function() {
        $s = fig_restriction_setup('GMTREE4');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        return fig_open_directly($s['students']['s40'], $s['course'], $r);
    }),

    // REQ-ADV-02 activity completion condition
    fig_scenario('REQ-ADV-02', 'normal', '"Complete" and "complete and failed"', function() {
        $s = fig_restriction_setup('GMCOMP1');
        $complete = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        $failed = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"completion","cm":"{P}","e":3}]}'));
        return ['complete' => fig_open($s, $complete, ['s85']), 'completeAndFailed' => fig_open($s, $failed, ['s40', 's85'])];
    }),
    fig_scenario('REQ-ADV-02', 'boundary', '"Complete" is not met by failed or not graded', function() {
        $s = fig_restriction_setup('GMCOMP2');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        return fig_open($s, $r, ['s40', 'snone']);
    }),
    fig_scenario('REQ-ADV-02', 'invalid', 'A missing activity is never met, also inside NOT', function() {
        $s = fig_restriction_setup('GMCOMP3');
        $r = fig_restricted($s, '{"op":"&","showc":[true],"c":[{"type":"completion","cm":999999,"e":1}]}');
        $not = fig_restricted($s, '{"op":"!&","show":true,"c":[{"type":"completion","cm":999999,"e":1}]}');
        return ['missing' => fig_open($s, $r, ['s85']), 'notMissing' => fig_open($s, $not, ['s85'])];
    }),
    fig_scenario('REQ-ADV-02', 'unauthorized', 'An activity of another course is treated as missing', function() {
        $s = fig_restriction_setup('GMCOMP4');
        $other = fig_course('GMCOMP4B');
        $q = fig_assign($other, 'Golden Q');
        $r = fig_restricted($s, '{"op":"&","showc":[true],"c":[{"type":"completion","cm":' . $q->cmid . ',"e":0}]}');
        return fig_open($s, $r, ['snone']);
    }),

    // REQ-ADV-03 date condition (the systems' clocks cannot be set from outside, so an hour before and after now)
    fig_scenario('REQ-ADV-03', 'normal', '"From an hour ago" and "until in an hour" are met', function() {
        $s = fig_restriction_setup('GMDATE1');
        $from = fig_restricted($s, '{"op":"&","showc":[true],"c":[{"type":"date","d":">=","t":' . (time() - HOURSECS) . '}]}');
        $until = fig_restricted($s, '{"op":"&","showc":[true],"c":[{"type":"date","d":"<","t":' . (time() + HOURSECS) . '}]}');
        return ['from' => fig_open($s, $from, ['snone']), 'until' => fig_open($s, $until, ['snone'])];
    }),
    fig_scenario('REQ-ADV-03', 'boundary', '"From in an hour" and "until an hour ago" are not met; NOT swaps them', function() {
        $s = fig_restriction_setup('GMDATE2');
        $from = fig_restricted($s, '{"op":"&","showc":[true],"c":[{"type":"date","d":">=","t":' . (time() + HOURSECS) . '}]}');
        $until = fig_restricted($s, '{"op":"&","showc":[true],"c":[{"type":"date","d":"<","t":' . (time() - HOURSECS) . '}]}');
        $notfrom = fig_restricted($s, '{"op":"!&","show":true,"c":[{"type":"date","d":">=","t":' . (time() + HOURSECS) . '}]}');
        return ['from' => fig_open($s, $from, ['snone']), 'until' => fig_open($s, $until, ['snone']),
            'notFrom' => fig_open($s, $notfrom, ['snone'])];
    }),
    fig_scenario('REQ-ADV-03', 'invalid', 'A direction other than >= or < is refused', function() {
        $s = fig_restriction_setup('GMDATE3');
        $tree = '{"op":"&","showc":[true],"c":[{"type":"date","d":"<=","t":' . time() . '}]}';
        try {
            // The tree accepts any condition object; the date condition checks its direction when it is built.
            new \availability_date\condition(json_decode($tree)->c[0]);
            return ['rejected' => false];
        } catch (coding_exception $e) {
            return ['rejected' => true];
        }
    }),
    fig_scenario('REQ-ADV-03', 'unauthorized', 'A student cannot open R by its id before its date', function() {
        $s = fig_restriction_setup('GMDATE4');
        $r = fig_restricted($s, '{"op":"&","showc":[true],"c":[{"type":"date","d":">=","t":' . (time() + HOURSECS) . '}]}');
        return fig_open_directly($s['students']['snone'], $s['course'], $r);
    }),

    // REQ-ADV-04 grade condition
    fig_scenario('REQ-ADV-04', 'normal', 'At least 72 %: 85 yes; below 72 %: 40 yes', function() {
        $s = fig_restriction_setup('GMGRD1');
        $min = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"grade","id":"{PITEM}","min":72}]}'));
        $max = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"grade","id":"{PITEM}","max":72}]}'));
        return ['atLeast72' => fig_open($s, $min, ['s85']), 'below72' => fig_open($s, $max, ['s40'])];
    }),
    fig_scenario('REQ-ADV-04', 'boundary', 'Exactly 72 %: "at least 72" yes, "below 72" no', function() {
        $s = fig_restriction_setup('GMGRD2');
        $min = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"grade","id":"{PITEM}","min":72}]}'));
        $max = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"grade","id":"{PITEM}","max":72}]}'));
        return ['atLeast72' => fig_open($s, $min, ['s72']), 'below72' => fig_open($s, $max, ['s72'])];
    }),
    fig_scenario('REQ-ADV-04', 'invalid', 'Without a grade the condition is never met, even "at least 0 %"', function() {
        $s = fig_restriction_setup('GMGRD3');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"grade","id":"{PITEM}","min":0}]}'));
        return fig_open($s, $r, ['snone']);
    }),
    fig_scenario('REQ-ADV-04', 'unauthorized', 'A student below the grade cannot open R by its id', function() {
        $s = fig_restriction_setup('GMGRD4');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"grade","id":"{PITEM}","min":80}]}'));
        return fig_open_directly($s['students']['s72'], $s['course'], $r);
    }),

    // REQ-ADV-05 course completion
    fig_scenario('REQ-ADV-05', 'normal', 'B requires completion of A: complete for who completed A only', function() {
        $a = fig_completion_course('GMCCA1', ['self' => true]);
        $b = fig_completion_course('GMCCB1', ['course' => $a]);
        $done = fig_user('gmdone');
        $notdone = fig_user('gmnotdone');
        foreach ([$a, $b] as $c) {
            fig_enrol($done, $c);
            fig_enrol($notdone, $c);
        }
        fig_self_complete($done, $a);
        fig_completion_cron();
        return ['completedA' => fig_course_complete($b, $done), 'didNotCompleteA' => fig_course_complete($b, $notdone)];
    }),
    fig_scenario('REQ-ADV-05', 'boundary', 'One of two criteria met: not complete with ALL, complete with ANY', function() {
        $a = fig_completion_course('GMCCA2', ['self' => true]);
        $all = fig_completion_course('GMCCALL2', ['course' => $a, 'role' => 'editingteacher'], COMPLETION_AGGREGATION_ALL);
        $any = fig_completion_course('GMCCANY2', ['course' => $a, 'role' => 'editingteacher'], COMPLETION_AGGREGATION_ANY);
        $u = fig_user('gmstudent');
        foreach ([$a, $all, $any] as $c) {
            fig_enrol($u, $c);
        }
        fig_self_complete($u, $a);
        fig_completion_cron();
        return ['all' => fig_course_complete($all, $u), 'any' => fig_course_complete($any, $u)];
    }),
    fig_scenario('REQ-ADV-05', 'invalid', 'Without completion criteria nothing is tracked and nothing is complete', function() {
        $c = fig_course('GMCC3', ['enablecompletion' => 0]);
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        $info = new completion_info(get_course($c->id));
        return ['tracked' => $info->is_enabled() && $info->has_criteria(), 'complete' => $info->is_course_complete($u->id)];
    }),
    fig_scenario('REQ-ADV-05', 'unauthorized', 'A student may not mark another student complete', function() {
        $c = fig_completion_course('GMCC4', ['role' => 'editingteacher']);
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        return ['allowed' => has_capability('moodle/course:markcomplete', context_course::instance($c->id), $u)];
    }),

    // REQ-ADV-06 what the student sees
    fig_scenario('REQ-ADV-06', 'normal', 'A shown restriction: greyed out with "Not available unless: ..."', function() {
        $s = fig_restriction_setup('GMSEE1');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true],"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        return fig_view($s['students']['s40'], $s['course'], $r);
    }),
    fig_scenario('REQ-ADV-06', 'boundary', 'An OR tree says "Not available unless any of:"', function() {
        $s = fig_restriction_setup('GMSEE2');
        $r = fig_restricted($s, fig_tree($s, '{"op":"|","show":true,"c":[{"type":"completion","cm":"{P}","e":1},'
            . '{"type":"grade","id":"{PITEM}","min":80}]}'));
        $view = fig_view($s['students']['s40'], $s['course'], $r);
        return ['open' => $view['open'], 'shown' => $view['shown'],
            'heading' => substr($view['text'], 0, strlen('Not available unless any of:'))];
    }),
    fig_scenario('REQ-ADV-06', 'invalid', 'A hidden child that fails in an AND tree hides the whole item', function() {
        $s = fig_restriction_setup('GMSEE3');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[true,false],"c":[{"type":"grade","id":"{PITEM}","min":0},'
            . '{"type":"completion","cm":"{P}","e":1}]}'));
        return fig_view($s['students']['s40'], $s['course'], $r);
    }),
    fig_scenario('REQ-ADV-06', 'unauthorized', 'A hidden restricted item cannot be opened by its id', function() {
        $s = fig_restriction_setup('GMSEE4');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[false],"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        return fig_open_directly($s['students']['s40'], $s['course'], $r);
    }),

    // REQ-ADV-07 who may bypass restrictions
    fig_scenario('REQ-ADV-07', 'normal', 'A non-editing teacher opens a hidden restricted item', function() {
        $s = fig_restriction_setup('GMBYP1');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[false],"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        $t = fig_user('gmteacher');
        fig_enrol($t, $s['course'], 'teacher');
        return fig_open_directly($t, $s['course'], $r);
    }),
    fig_scenario('REQ-ADV-07', 'boundary', 'Editing teacher and manager may too', function() {
        $s = fig_restriction_setup('GMBYP2');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[false],"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        $out = [];
        foreach (['editingteacher', 'manager'] as $role) {
            $u = fig_user('gm' . $role);
            fig_enrol($u, $s['course'], $role);
            $out[$role] = fig_open_directly($u, $s['course'], $r)['opened'];
        }
        return $out;
    }),
    fig_scenario('REQ-ADV-07', 'invalid', 'A teacher of another course may not open it', function() {
        $s = fig_restriction_setup('GMBYP3');
        $r = fig_restricted($s, fig_tree($s, '{"op":"&","showc":[false],"c":[{"type":"completion","cm":"{P}","e":1}]}'));
        $t = fig_user('gmteacher');
        fig_enrol($t, fig_course('GMBYP3B'), 'editingteacher');
        return fig_open_directly($t, $s['course'], $r);
    }),
    fig_scenario('REQ-ADV-07', 'unauthorized', 'A student has no moodle/course:ignoreavailabilityrestrictions', function() {
        $s = fig_restriction_setup('GMBYP4');
        return ['allowed' => has_capability('moodle/course:ignoreavailabilityrestrictions',
            context_course::instance($s['course']->id), $s['students']['s40'])];
    }),

    // REQ-ADV-08 completion of other courses affects only completion
    fig_scenario('REQ-ADV-08', 'normal', 'A student is enrolled in B although A is not complete', function() {
        $a = fig_completion_course('GMOTHA1', ['self' => true]);
        $b = fig_completion_course('GMOTHB1', ['course' => $a]);
        $u = fig_user('gmstudent');
        fig_enrol($u, $a);
        fig_enrol($u, $b);
        return ['active' => is_enrolled(context_course::instance($b->id), $u, '', true)];
    }),
    fig_scenario('REQ-ADV-08', 'boundary', 'With self enrolment on, a student without A may enrol in B', function() {
        global $DB;
        $a = fig_completion_course('GMOTHA2', ['self' => true]);
        $b = fig_completion_course('GMOTHB2', ['course' => $a]);
        $instance = $DB->get_record('enrol', ['courseid' => $b->id, 'enrol' => 'self'], '*', MUST_EXIST);
        $DB->update_record('enrol', (object) ['id' => $instance->id, 'status' => ENROL_INSTANCE_ENABLED, 'customint6' => 1]);
        $u = fig_user('gmstudent');
        fig_enrol($u, $a);
        fig_as($u);
        $instance = $DB->get_record('enrol', ['id' => $instance->id]);
        return ['mayEnrol' => enrol_get_plugin('self')->can_self_enrol($instance, true) === true];
    }),
    fig_scenario('REQ-ADV-08', 'invalid', 'A restriction cannot refer to another course', function() {
        $s = fig_restriction_setup('GMOTH3');
        try {
            // Every installed condition plugin: completion, date, grade, group, grouping, profile. No "course".
            new \core_availability\tree(json_decode('{"op":"&","showc":[true],"c":[{"type":"course","id":1}]}'));
            return ['rejected' => false];
        } catch (coding_exception $e) {
            return ['rejected' => true];
        }
    }),
    fig_scenario('REQ-ADV-08', 'unauthorized', 'Completing A does not give access to B without an enrolment', function() {
        $a = fig_completion_course('GMOTHA4', ['self' => true]);
        $b = fig_completion_course('GMOTHB4', ['course' => $a]);
        $u = fig_user('gmstudent');
        fig_enrol($u, $a);
        fig_self_complete($u, $a);
        fig_completion_cron();
        fig_as($u);
        return ['access' => can_access_course(get_course($b->id), null, '', true)];
    }),
];
