<?php
// Assignment (REQ-ASG-01..07, docs/srs/modules/assignment.md). The new system's side is AssignmentRulesGoldenMasterTest.
// Students act through Moodle's own web service functions (mod_assign_external), which do the same checks as the web
// pages. The systems' clocks cannot be set from outside, so dates are an hour or a day before or after now.

defined('MOODLE_INTERNAL') || die();

require_once($CFG->dirroot . '/mod/assign/locallib.php');
require_once($CFG->dirroot . '/mod/assign/externallib.php');
require_once($CFG->dirroot . '/course/modlib.php');
require_once($CFG->dirroot . '/mod/assign/mod_form.php');

/** Settings both systems get explicitly; $settings uses Moodle's names and overrides them. */
function fig_assignment(stdClass $course, array $settings = []): array {
    $defaults = ['course' => $course->id, 'name' => 'Golden assignment', 'grade' => 100,
        'allowsubmissionsfromdate' => time() - HOURSECS, 'duedate' => time() + DAYSECS, 'cutoffdate' => time() + 2 * DAYSECS,
        'submissiondrafts' => 0, 'requiresubmissionstatement' => 0, 'assignsubmission_onlinetext_enabled' => 1,
        'assignsubmission_file_enabled' => 0, 'assignsubmission_file_maxfiles' => 1, 'maxattempts' => 1,
        'attemptreopenmethod' => ASSIGN_ATTEMPT_REOPEN_METHOD_MANUAL, 'gradingduedate' => 0];
    $record = fig_gen()->create_module('assign', $settings + $defaults);
    $cm = get_coursemodule_from_instance('assign', $record->id, $course->id, false, MUST_EXIST);
    return ['record' => $record, 'cm' => $cm, 'course' => $course];
}

function fig_assign_object(array $a): assign {
    return new assign(context_module::instance($a['cm']->id), $a['cm'], $a['course']);
}

function fig_ws(callable $call) {
    global $COURSE, $SITE;
    $COURSE = $SITE; // validate_context() keeps the course in $COURSE
    return $call();
}

/** A draft file area of the current user with $count files. */
function fig_draft_files(int $count): int {
    global $USER;
    $draftid = file_get_unused_draft_itemid();
    $fs = get_file_storage();
    for ($i = 1; $i <= $count; $i++) {
        $fs->create_file_from_string(['contextid' => context_user::instance($USER->id)->id, 'component' => 'user',
            'filearea' => 'draft', 'itemid' => $draftid, 'filepath' => '/', 'filename' => "golden$i.txt"], "golden file $i");
    }
    return $draftid;
}

/** $user saves online text (or $files files, when $files is not null) through mod_assign_save_submission. */
function fig_save(stdClass $user, array $a, ?int $files = null): bool {
    fig_as($user);
    $data = $files === null
        ? ['onlinetext_editor' => ['text' => 'Golden text', 'format' => FORMAT_HTML, 'itemid' => file_get_unused_draft_itemid()]]
        : ['files_filemanager' => fig_draft_files($files)];
    try {
        $warnings = fig_ws(fn() => mod_assign_external::save_submission($a['record']->id, $data));
    } catch (moodle_exception $e) {
        return false;
    } finally {
        \core\session\manager::set_user(get_admin());
    }
    return empty($warnings);
}

function fig_submit(stdClass $user, array $a, bool $accept): bool {
    fig_as($user);
    try {
        $warnings = fig_ws(fn() => mod_assign_external::submit_for_grading($a['record']->id, $accept));
    } catch (moodle_exception $e) {
        return false;
    } finally {
        \core\session\manager::set_user(get_admin());
    }
    return empty($warnings);
}

/** Status of $user's latest attempt as the status page shows it: status, late, can edit. */
function fig_status(stdClass $user, array $a): array {
    $assign = fig_assign_object($a);
    $submission = $assign->get_user_submission($user->id, false);
    $flags = $assign->get_user_flags($user->id, false);
    $due = (int) $assign->get_instance($user->id)->duedate;
    if ($flags && $flags->extensionduedate > $due) {
        $due = (int) $flags->extensionduedate;
    }
    return ['status' => $submission ? $submission->status : 'new',
        'late' => $submission && $due && $submission->timemodified > $due,
        'canEdit' => $assign->can_edit_submission($user->id, $user->id) && $assign->submissions_open($user->id)];
}

/** Files of $user's latest attempt. */
function fig_file_count(stdClass $user, array $a): int {
    $assign = fig_assign_object($a);
    $submission = $assign->get_user_submission($user->id, false);
    return $submission ? count(get_file_storage()->get_area_files(context_module::instance($a['cm']->id)->id,
        'assignsubmission_file', 'submission_files', $submission->id, 'id', false)) : 0;
}

function fig_student_in(array $a, string $name = 'gmstudent'): stdClass {
    $u = fig_user($name);
    fig_enrol($u, $a['course']);
    return $u;
}

function fig_teacher_in(array $a, string $role = 'editingteacher'): stdClass {
    $t = fig_user('gm' . $role);
    fig_enrol($t, $a['course'], $role);
    return $t;
}

/** $grader grades $user through mod_assign_save_grade; returns the latest attempt number afterwards, or false. */
function fig_grade(stdClass $grader, stdClass $user, array $a, float $grade, bool $addattempt = false, int $attempt = -1) {
    fig_as($grader);
    try {
        fig_ws(fn() => mod_assign_external::save_grade($a['record']->id, $user->id, $grade, $attempt, $addattempt, '', false));
    } catch (moodle_exception $e) {
        return false;
    } finally {
        \core\session\manager::set_user(get_admin());
    }
    return fig_latest_attempt($user, $a);
}

function fig_latest_attempt(stdClass $user, array $a): int {
    $s = fig_assign_object($a)->get_user_submission($user->id, false);
    return $s ? (int) $s->attemptnumber : -1;
}

/** "Allow another attempt" on the grading table (assign::add_attempt(), after process_add_attempt's capability check). */
function fig_add_attempt(stdClass $grader, stdClass $user, array $a): array {
    $assign = fig_assign_object($a);
    if (!has_capability('mod/assign:grade', context_module::instance($a['cm']->id), $grader)) {
        return ['granted' => false];
    }
    fig_as($grader);
    $method = new ReflectionMethod(assign::class, 'add_attempt');
    $granted = $method->invoke($assign, $user->id);
    \core\session\manager::set_user(get_admin());
    $s = fig_assign_object($a)->get_user_submission($user->id, false);
    return $granted ? ['granted' => true, 'attempt' => (int) $s->attemptnumber, 'status' => $s->status] : ['granted' => false];
}

/** The assignment settings form (mod_assign_mod_form::validation): is a new assignment with these dates accepted? */
function fig_dates_accepted(stdClass $course, int $from, int $due, int $cutoff): bool {
    global $PAGE;
    [$module, $context, $cw, $cm, $data] = prepare_new_moduleinfo_data($course, 'assign', 0);
    $PAGE->set_url('/course/modedit.php');
    $PAGE->set_context(context_course::instance($course->id));
    $form = new mod_assign_mod_form($data, $cw->section, $cm, $course);
    $input = ['instance' => 0, 'coursemodule' => 0, 'availabilityconditionsjson' => ''] + (array) $data + ['name' => 'Golden',
        'allowsubmissionsfromdate' => $from, 'duedate' => $due, 'cutoffdate' => $cutoff, 'gradingduedate' => 0,
        'maxattempts' => 1, 'blindmarking' => 0, 'attemptreopenmethod' => 'manual', 'grade' => 100];
    return empty($form->validation($input, []));
}

return [
    // REQ-ASG-01 submission window
    fig_scenario('REQ-ASG-01', 'normal', 'In an open window the student saves work', function() {
        $a = fig_assignment(fig_course('GMWIN1'));
        return ['saved' => fig_save(fig_student_in($a), $a)];
    }),
    fig_scenario('REQ-ASG-01', 'boundary', 'Before opening, after cut-off, after cut-off with a later extension, no cut-off', function() {
        $before = fig_assignment(fig_course('GMWIN2A'), ['allowsubmissionsfromdate' => time() + HOURSECS,
            'duedate' => time() + DAYSECS]);
        $closed = fig_assignment(fig_course('GMWIN2B'), ['duedate' => time() - 2 * HOURSECS, 'cutoffdate' => time() - HOURSECS,
            'allowsubmissionsfromdate' => time() - DAYSECS]);
        $extended = fig_assignment(fig_course('GMWIN2C'), ['duedate' => time() - 2 * HOURSECS, 'cutoffdate' => time() - HOURSECS,
            'allowsubmissionsfromdate' => time() - DAYSECS]);
        $nocutoff = fig_assignment(fig_course('GMWIN2D'), ['duedate' => time() - HOURSECS, 'cutoffdate' => 0,
            'allowsubmissionsfromdate' => time() - DAYSECS]);
        $u = fig_student_in($extended, 'gmextended');
        fig_assign_object($extended)->save_user_extension($u->id, time() + DAYSECS);
        return ['beforeOpening' => fig_save(fig_student_in($before, 'gmbefore'), $before),
            'afterCutoff' => fig_save(fig_student_in($closed, 'gmclosed'), $closed),
            'afterCutoffWithLaterExtension' => fig_save($u, $extended),
            'noCutoffAfterDue' => fig_save(fig_student_in($nocutoff, 'gmnocutoff'), $nocutoff)];
    }),
    fig_scenario('REQ-ASG-01', 'invalid', 'Due date equal to opening, and cut-off before the due date, are refused', function() {
        $c = fig_course('GMWIN3');
        $t = time();
        return ['dueEqualsOpening' => fig_dates_accepted($c, $t, $t, 0),
            'cutoffBeforeDue' => fig_dates_accepted($c, $t, $t + DAYSECS, $t + HOURSECS),
            'valid' => fig_dates_accepted($c, $t, $t + DAYSECS, $t + DAYSECS)];
    }),
    fig_scenario('REQ-ASG-01', 'unauthorized', 'A student may not grant an extension', function() {
        $a = fig_assignment(fig_course('GMWIN4'));
        $u = fig_student_in($a);
        return ['allowed' => has_capability('mod/assign:grantextension', context_module::instance($a['cm']->id), $u)];
    }),

    // REQ-ASG-02 due date and lateness
    fig_scenario('REQ-ASG-02', 'normal', 'Work saved before the due date is not late', function() {
        $a = fig_assignment(fig_course('GMLATE1'), ['duedate' => time() + HOURSECS]);
        $u = fig_student_in($a);
        return ['saved' => fig_save($u, $a), 'late' => fig_status($u, $a)['late']];
    }),
    fig_scenario('REQ-ASG-02', 'boundary', 'After the due date but before the cut-off: saved, and late', function() {
        $a = fig_assignment(fig_course('GMLATE2'), ['duedate' => time() - HOURSECS, 'allowsubmissionsfromdate' => time() - DAYSECS]);
        $u = fig_student_in($a);
        return ['saved' => fig_save($u, $a), 'late' => fig_status($u, $a)['late']];
    }),
    fig_scenario('REQ-ASG-02', 'invalid', 'After the due date with a later extension: not late', function() {
        $a = fig_assignment(fig_course('GMLATE3'), ['duedate' => time() - HOURSECS, 'allowsubmissionsfromdate' => time() - DAYSECS]);
        $u = fig_student_in($a);
        fig_assign_object($a)->save_user_extension($u->id, time() + DAYSECS);
        return ['saved' => fig_save($u, $a), 'late' => fig_status($u, $a)['late']];
    }),
    fig_scenario('REQ-ASG-02', 'unauthorized', 'A student may not read the submission status of another student', function() {
        $a = fig_assignment(fig_course('GMLATE4'));
        $u = fig_student_in($a);
        $other = fig_student_in($a, 'gmother');
        fig_save($other, $a);
        fig_as($u);
        try {
            fig_ws(fn() => mod_assign_external::get_submission_status($a['record']->id, $other->id));
            return ['allowed' => true];
        } catch (moodle_exception $e) {
            return ['allowed' => false];
        }
    }),

    // REQ-ASG-03 student eligibility and locks
    fig_scenario('REQ-ASG-03', 'normal', 'An eligible student edits a draft', function() {
        $a = fig_assignment(fig_course('GMELIG1'), ['submissiondrafts' => 1]);
        $u = fig_student_in($a);
        fig_save($u, $a);
        return ['savedAgain' => fig_save($u, $a)];
    }),
    fig_scenario('REQ-ASG-03', 'boundary', 'A locked submission or a locked gradebook grade blocks editing', function() {
        $a = fig_assignment(fig_course('GMELIG2'), ['submissiondrafts' => 1]);
        $locked = fig_student_in($a, 'gmlocked');
        fig_assign_object($a)->lock_submission($locked->id);
        $gradelocked = fig_student_in($a, 'gmgradelocked');
        $item = grade_item::fetch(['courseid' => $a['course']->id, 'itemtype' => 'mod', 'itemmodule' => 'assign',
            'iteminstance' => $a['record']->id]);
        $item->update_final_grade($gradelocked->id, 50, 'golden');
        grade_grade::fetch(['itemid' => $item->id, 'userid' => $gradelocked->id])->set_locked(1);
        return ['assignmentLock' => fig_save($locked, $a), 'gradebookLock' => fig_save($gradelocked, $a)];
    }),
    fig_scenario('REQ-ASG-03', 'invalid', 'With drafts on, a submitted attempt is closed to the student', function() {
        $a = fig_assignment(fig_course('GMELIG3'), ['submissiondrafts' => 1]);
        $u = fig_student_in($a);
        fig_save($u, $a);
        fig_submit($u, $a, false);
        return ['editAfterSubmit' => fig_save($u, $a)];
    }),
    fig_scenario('REQ-ASG-03', 'unauthorized', 'A user who is not enrolled may not save', function() {
        $a = fig_assignment(fig_course('GMELIG4'));
        return ['saved' => fig_save(fig_user('gmoutsider'), $a)];
    }),

    // REQ-ASG-04 draft and final submission
    fig_scenario('REQ-ASG-04', 'normal', 'With drafts on, saved work is a draft and stays editable', function() {
        $a = fig_assignment(fig_course('GMDRAFT1'), ['submissiondrafts' => 1]);
        $u = fig_student_in($a);
        fig_save($u, $a);
        $s = fig_status($u, $a);
        return ['status' => $s['status'], 'canEdit' => $s['canEdit']];
    }),
    fig_scenario('REQ-ASG-04', 'boundary', 'With drafts off, saved work is submitted at once', function() {
        $a = fig_assignment(fig_course('GMDRAFT2'), ['submissiondrafts' => 0]);
        $u = fig_student_in($a);
        fig_save($u, $a);
        return ['status' => fig_status($u, $a)['status']];
    }),
    fig_scenario('REQ-ASG-04', 'invalid', 'Submitting without accepting the statement is refused; accepted it is submitted', function() {
        $a = fig_assignment(fig_course('GMDRAFT3'), ['submissiondrafts' => 1, 'requiresubmissionstatement' => 1]);
        $u = fig_student_in($a);
        fig_save($u, $a);
        $without = fig_submit($u, $a, false);
        $with = fig_submit($u, $a, true);
        return ['withoutStatement' => $without, 'withStatement' => $with, 'status' => fig_status($u, $a)['status'],
            'editAfter' => fig_save($u, $a)];
    }),
    fig_scenario('REQ-ASG-04', 'unauthorized', 'A teacher has no mod/assign:submit and cannot submit work', function() {
        $a = fig_assignment(fig_course('GMDRAFT4'));
        return ['saved' => fig_save(fig_teacher_in($a), $a)];
    }),

    // REQ-ASG-05 file submissions
    fig_scenario('REQ-ASG-05', 'normal', 'File-only, at most 1 file: one file is stored on the attempt', function() {
        $a = fig_assignment(fig_course('GMFILE1'), ['assignsubmission_onlinetext_enabled' => 0,
            'assignsubmission_file_enabled' => 1, 'assignsubmission_file_maxfiles' => 1]);
        $u = fig_student_in($a);
        return ['saved' => fig_save($u, $a, 1), 'files' => fig_file_count($u, $a)];
    }),
    fig_scenario('REQ-ASG-05', 'boundary', 'At most 2 files: 2 are stored, 3 never become more than 2', function() {
        $a = fig_assignment(fig_course('GMFILE2'), ['assignsubmission_onlinetext_enabled' => 0,
            'assignsubmission_file_enabled' => 1, 'assignsubmission_file_maxfiles' => 2]);
        $two = fig_student_in($a, 'gmtwo');
        $three = fig_student_in($a, 'gmthree');
        fig_save($two, $a, 2);
        fig_save($three, $a, 3);
        return ['twoFiles' => fig_file_count($two, $a), 'moreThanTheLimitStored' => fig_file_count($three, $a) > 2];
    }),
    fig_scenario('REQ-ASG-05', 'invalid', 'A file-only save with no file is refused', function() {
        $a = fig_assignment(fig_course('GMFILE3'), ['assignsubmission_onlinetext_enabled' => 0,
            'assignsubmission_file_enabled' => 1, 'assignsubmission_file_maxfiles' => 1]);
        $u = fig_student_in($a);
        return ['saved' => fig_save($u, $a, 0), 'files' => fig_file_count($u, $a)];
    }),
    fig_scenario('REQ-ASG-05', 'unauthorized', 'A student may not change the file settings of the assignment', function() {
        $a = fig_assignment(fig_course('GMFILE4'));
        $u = fig_student_in($a);
        return ['allowed' => has_capability('moodle/course:manageactivities', context_module::instance($a['cm']->id), $u)];
    }),

    // REQ-ASG-06 attempt limit
    fig_scenario('REQ-ASG-06', 'normal', 'At most 2 attempts: the second is granted as attempt 1, a third is not', function() {
        $a = fig_assignment(fig_course('GMATT1'), ['maxattempts' => 2]);
        $u = fig_student_in($a);
        $t = fig_teacher_in($a);
        fig_save($u, $a);
        return ['second' => fig_add_attempt($t, $u, $a), 'third' => fig_add_attempt($t, $u, $a)['granted']];
    }),
    fig_scenario('REQ-ASG-06', 'boundary', 'Unlimited attempts: attempt 1 to 2 is granted', function() {
        $a = fig_assignment(fig_course('GMATT2'), ['maxattempts' => ASSIGN_UNLIMITED_ATTEMPTS]);
        $u = fig_student_in($a);
        $t = fig_teacher_in($a);
        fig_save($u, $a);
        fig_add_attempt($t, $u, $a);
        fig_save($u, $a);
        return fig_add_attempt($t, $u, $a);
    }),
    fig_scenario('REQ-ASG-06', 'invalid', 'Without a submission the direct action grants no attempt', function() {
        $a = fig_assignment(fig_course('GMATT3'), ['maxattempts' => 2]);
        return fig_add_attempt(fig_teacher_in($a), fig_student_in($a), $a);
    }),
    fig_scenario('REQ-ASG-06', 'unauthorized', 'A student may not grant attempts', function() {
        $a = fig_assignment(fig_course('GMATT4'), ['maxattempts' => 2]);
        $u = fig_student_in($a);
        $other = fig_student_in($a, 'gmother');
        fig_save($other, $a);
        return fig_add_attempt($u, $other, $a);
    }),

    // REQ-ASG-07 reopening after grading
    fig_scenario('REQ-ASG-07', 'normal', 'Manual: a grade without "allow another attempt" keeps attempt 0, with it opens 1', function() {
        $a = fig_assignment(fig_course('GMREO1'), ['maxattempts' => 3]);
        $t = fig_teacher_in($a);
        $off = fig_student_in($a, 'gmoff');
        $on = fig_student_in($a, 'gmon');
        fig_save($off, $a);
        fig_save($on, $a);
        return ['optionOff' => fig_grade($t, $off, $a, 40, false), 'optionOn' => fig_grade($t, $on, $a, 40, true)];
    }),
    fig_scenario('REQ-ASG-07', 'boundary', 'Automatic: grading opens attempt 1; regrading the older attempt opens nothing', function() {
        $a = fig_assignment(fig_course('GMREO2'), ['maxattempts' => 3,
            'attemptreopenmethod' => ASSIGN_ATTEMPT_REOPEN_METHOD_AUTOMATIC]);
        $t = fig_teacher_in($a);
        $u = fig_student_in($a);
        fig_save($u, $a);
        $after = fig_grade($t, $u, $a, 80);
        return ['afterGrading' => $after, 'afterRegradingAttempt0' => fig_grade($t, $u, $a, 90, false, 0)];
    }),
    fig_scenario('REQ-ASG-07', 'invalid', 'Until pass: a failing grade opens another attempt, a passing one does not', function() {
        $a = fig_assignment(fig_course('GMREO3'), ['maxattempts' => 3, 'gradepass' => 50,
            'attemptreopenmethod' => ASSIGN_ATTEMPT_REOPEN_METHOD_UNTILPASS]);
        $t = fig_teacher_in($a);
        $fail = fig_student_in($a, 'gmfail');
        $pass = fig_student_in($a, 'gmpass');
        fig_save($fail, $a);
        fig_save($pass, $a);
        return ['failed' => fig_grade($t, $fail, $a, 40), 'passed' => fig_grade($t, $pass, $a, 60)];
    }),
    fig_scenario('REQ-ASG-07', 'unauthorized', 'A student may not grade, so cannot reopen anything', function() {
        $a = fig_assignment(fig_course('GMREO4'), ['maxattempts' => 3]);
        $u = fig_student_in($a);
        $other = fig_student_in($a, 'gmother');
        fig_save($other, $a);
        return ['graded' => fig_grade($u, $other, $a, 40, true) !== false, 'latestAttempt' => fig_latest_attempt($other, $a)];
    }),
];
