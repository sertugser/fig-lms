<?php
// The two Moodle bugs the new system fixes (docs/bugs/). Here Moodle must still show the bug; the new system's side,
// BugFixGoldenMasterTest, checks that Moodle's snapshot shows it and that the new system gives the fixed result.

defined('MOODLE_INTERNAL') || die();

require_once(__DIR__ . '/assignment.php');

return [
    // MDL-85503 (REQ-CRS-10): with course browsing prevented, a student sees nothing, not even an enrolled course.
    fig_scenario('REQ-CRS-10', 'bugfix', 'MDL-85503: without course browsing a student still finds the category and course they are enrolled in', function() {
        global $DB;
        $category = fig_gen()->create_category(['name' => 'Golden bug category']);
        $mine = fig_course('GMBUG1', ['category' => $category->id]);
        $other = fig_course('GMBUG1B', ['category' => $category->id]);
        $u = fig_user('gmstudent');
        fig_enrol($u, $mine);
        // The documented way to stop everybody from browsing all courses (docs/bugs/MDL-85503.md, step 4).
        assign_capability('moodle/category:viewcourselist', CAP_PREVENT, $DB->get_field('role', 'id', ['shortname' => 'user']),
            context_system::instance()->id, true);
        accesslib_clear_all_caches(true);
        cache_helper::purge_all();
        $view = function(stdClass $user) use ($category, $mine, $other): array {
            fig_as($user);
            try {
                $shown = core_course_category::get($category->id, IGNORE_MISSING);
                $courses = $shown ? array_map(fn($c) => $c->shortname, $shown->get_courses()) : [];
                return ['categoryShown' => $shown !== null, 'enrolledCourseShown' => in_array($mine->shortname, $courses, true),
                    'otherCourseShown' => in_array($other->shortname, $courses, true)];
            } finally {
                \core\session\manager::set_user(get_admin());
            }
        };
        return ['student' => $view($u), 'admin' => $view(get_admin())];
    }),

    // MDL-87490 (REQ-ASG-08): reverting an ungraded submission to draft opens a new, empty attempt.
    fig_scenario('REQ-ASG-08', 'bugfix', 'MDL-87490: reverting an ungraded submission to draft keeps the same attempt and its file', function() {
        $a = fig_assignment(fig_course('GMBUG2'), ['submissiondrafts' => 1, 'requiresubmissionstatement' => 1,
            'assignsubmission_onlinetext_enabled' => 0, 'assignsubmission_file_enabled' => 1,
            'assignsubmission_file_maxfiles' => 1, 'maxattempts' => ASSIGN_UNLIMITED_ATTEMPTS,
            'attemptreopenmethod' => ASSIGN_ATTEMPT_REOPEN_METHOD_AUTOMATIC]);
        $u = fig_student_in($a);
        $t = fig_teacher_in($a);
        if (!fig_save($u, $a, 1) || !fig_submit($u, $a, true)) {
            throw new coding_exception('The student could not submit');
        }
        fig_as($t);
        fig_ws(fn() => mod_assign_external::revert_submissions_to_draft($a['record']->id, [$u->id]));
        \core\session\manager::set_user(get_admin());
        $status = fig_status($u, $a);
        return ['attempt' => fig_latest_attempt($u, $a), 'status' => $status['status'], 'canEdit' => $status['canEdit'],
            'filesInCurrentAttempt' => fig_file_count($u, $a)];
    }),
];
