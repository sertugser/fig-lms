<?php
// Identity (REQ-IDN-01..07, docs/srs/modules/identity.md). The new system's side is IdentityRulesGoldenMasterTest.

defined('MOODLE_INTERNAL') || die();

/** The new system's settings (fig.identity.*): lockout after 5 failures in 15 minutes for 15 minutes. */
function fig_lockout_like_new_system(): void {
    set_config('lockoutthreshold', 5);
    set_config('lockoutwindow', 15 * MINSECS);
    set_config('lockoutduration', 15 * MINSECS);
}

/** The new system's password policy: 12 characters, a digit, a lower-case, an upper-case and a non-alphanumeric one. */
function fig_password_policy_like_new_system(): void {
    set_config('passwordpolicy', 1);
    set_config('minpasswordlength', 12);
    set_config('minpassworddigits', 1);
    set_config('minpasswordlower', 1);
    set_config('minpasswordupper', 1);
    set_config('minpasswordnonalphanum', 1);
    set_config('maxconsecutiveidentchars', 0);
}

function fig_policy(string $password): array {
    fig_password_policy_like_new_system();
    $error = '';
    return ['accepted' => check_password_policy($password, $error)];
}

/**
 * May $user enter $course? As require_login() decides it for the user's own request: logged in as that user and with
 * active enrolments only (can_access_course() for another user also counts suspended enrolments).
 */
function fig_access(stdClass $user, stdClass $course): array {
    fig_as($user);
    return ['access' => can_access_course($course, null, '', true)];
}

/** May $user read the grades of all students of $course (moodle/grade:viewall)? */
function fig_view_all_grades(stdClass $user, stdClass $course): array {
    return ['allowed' => has_capability('moodle/grade:viewall', context_course::instance($course->id), $user)];
}

return [
    // REQ-IDN-01 login
    fig_scenario('REQ-IDN-01', 'normal', 'The right password logs in', function() {
        fig_user('gmlogin');
        return ['login' => fig_login('gmlogin', FIG_PASSWORD)];
    }),
    fig_scenario('REQ-IDN-01', 'boundary', 'A suspended account cannot log in, even with the right password', function() {
        fig_user('gmsuspended', ['suspended' => 1]);
        return ['login' => fig_login('gmsuspended', FIG_PASSWORD)];
    }),
    fig_scenario('REQ-IDN-01', 'invalid', 'A wrong password does not log in', function() {
        fig_user('gmwrong');
        return ['login' => fig_login('gmwrong', 'Wrong-pass-12!')];
    }),
    fig_scenario('REQ-IDN-01', 'unauthorized', 'An unknown username does not log in', function() {
        return ['login' => fig_login('gmnobody', FIG_PASSWORD)];
    }),

    // REQ-IDN-02 project roles
    fig_scenario('REQ-IDN-02', 'normal', 'Editing teacher may see all grades of the course', function() {
        $c = fig_course('GMROLE1');
        $u = fig_user('gmteacher');
        fig_enrol($u, $c, 'editingteacher');
        return fig_view_all_grades($u, $c);
    }),
    fig_scenario('REQ-IDN-02', 'boundary', 'Site administrator may see all grades without any role in the course', function() {
        $c = fig_course('GMROLE2');
        return fig_view_all_grades(get_admin(), $c);
    }),
    fig_scenario('REQ-IDN-02', 'invalid', 'A role in another course gives nothing in this course', function() {
        $c = fig_course('GMROLE3');
        $other = fig_course('GMROLE3B');
        $u = fig_user('gmteacher');
        fig_enrol($u, $other, 'editingteacher');
        return fig_view_all_grades($u, $c);
    }),
    fig_scenario('REQ-IDN-02', 'unauthorized', 'Student may not see all grades of the course', function() {
        $c = fig_course('GMROLE4');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c, 'student');
        return fig_view_all_grades($u, $c);
    }),

    // REQ-IDN-03 course access
    fig_scenario('REQ-IDN-03', 'normal', 'An enrolled student may enter the course', function() {
        $c = fig_course('GMACC1');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        return fig_access($u, $c);
    }),
    fig_scenario('REQ-IDN-03', 'boundary', 'A suspended enrolment does not give access', function() {
        $c = fig_course('GMACC2');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c, 'student', ['status' => ENROL_USER_SUSPENDED]);
        return fig_access($u, $c);
    }),
    fig_scenario('REQ-IDN-03', 'invalid', 'A user who is not enrolled may not enter', function() {
        $c = fig_course('GMACC3');
        $u = fig_user('gmstudent');
        return fig_access($u, $c);
    }),
    fig_scenario('REQ-IDN-03', 'unauthorized', 'Enrolled in one course, asking for another course id', function() {
        $c = fig_course('GMACC4');
        $other = fig_course('GMACC4B');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        return fig_access($u, $other);
    }),

    // REQ-IDN-04 capabilities per action
    fig_scenario('REQ-IDN-04', 'normal', 'Editing teacher may create an activity', function() {
        $c = fig_course('GMCAP1');
        $u = fig_user('gmteacher');
        fig_enrol($u, $c, 'editingteacher');
        return ['allowed' => has_capability('moodle/course:manageactivities', context_course::instance($c->id), $u)];
    }),
    fig_scenario('REQ-IDN-04', 'boundary', 'Editing teacher may grade submissions of an assignment', function() {
        $c = fig_course('GMCAP2');
        $u = fig_user('gmteacher');
        fig_enrol($u, $c, 'editingteacher');
        $a = fig_gen()->create_module('assign', ['course' => $c->id]);
        return ['allowed' => has_capability('mod/assign:grade', context_module::instance($a->cmid), $u)];
    }),
    fig_scenario('REQ-IDN-04', 'invalid', 'Student may not grade submissions of an assignment', function() {
        $c = fig_course('GMCAP3');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        $a = fig_gen()->create_module('assign', ['course' => $c->id]);
        return ['allowed' => has_capability('mod/assign:grade', context_module::instance($a->cmid), $u)];
    }),
    fig_scenario('REQ-IDN-04', 'unauthorized', 'Student may not create an activity', function() {
        $c = fig_course('GMCAP4');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        return ['allowed' => has_capability('moodle/course:manageactivities', context_course::instance($c->id), $u)];
    }),

    // REQ-IDN-05 manual enrolment
    fig_scenario('REQ-IDN-05', 'normal', 'Editing teacher may enrol users through manual enrolment', function() {
        $c = fig_course('GMENR1');
        $u = fig_user('gmteacher');
        fig_enrol($u, $c, 'editingteacher');
        return ['allowed' => has_capability('enrol/manual:enrol', context_course::instance($c->id), $u)];
    }),
    fig_scenario('REQ-IDN-05', 'boundary', 'Non-editing teacher may not enrol users', function() {
        $c = fig_course('GMENR2');
        $u = fig_user('gmteacher');
        fig_enrol($u, $c, 'teacher');
        return ['allowed' => has_capability('enrol/manual:enrol', context_course::instance($c->id), $u)];
    }),
    fig_scenario('REQ-IDN-05', 'invalid', 'Editing teacher of another course may not enrol users here', function() {
        $c = fig_course('GMENR3');
        $other = fig_course('GMENR3B');
        $u = fig_user('gmteacher');
        fig_enrol($u, $other, 'editingteacher');
        return ['allowed' => has_capability('enrol/manual:enrol', context_course::instance($c->id), $u)];
    }),
    fig_scenario('REQ-IDN-05', 'unauthorized', 'Student may not enrol users', function() {
        $c = fig_course('GMENR4');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        return ['allowed' => has_capability('enrol/manual:enrol', context_course::instance($c->id), $u)];
    }),

    // REQ-IDN-06 lockout (with the new system's threshold, window and duration)
    fig_scenario('REQ-IDN-06', 'normal', 'After 5 wrong passwords even the right one is refused', function() {
        fig_lockout_like_new_system();
        fig_user('gmlocked');
        for ($i = 0; $i < 5; $i++) {
            fig_login('gmlocked', 'Wrong-pass-12!');
        }
        return ['login' => fig_login('gmlocked', FIG_PASSWORD)];
    }),
    fig_scenario('REQ-IDN-06', 'boundary', 'After 4 wrong passwords the right one still logs in', function() {
        fig_lockout_like_new_system();
        fig_user('gmalmost');
        for ($i = 0; $i < 4; $i++) {
            fig_login('gmalmost', 'Wrong-pass-12!');
        }
        return ['login' => fig_login('gmalmost', FIG_PASSWORD)];
    }),
    fig_scenario('REQ-IDN-06', 'invalid', 'A successful login in between starts the count again', function() {
        fig_lockout_like_new_system();
        fig_user('gmreset');
        for ($i = 0; $i < 4; $i++) {
            fig_login('gmreset', 'Wrong-pass-12!');
        }
        fig_login('gmreset', FIG_PASSWORD);
        for ($i = 0; $i < 4; $i++) {
            fig_login('gmreset', 'Wrong-pass-12!');
        }
        return ['login' => fig_login('gmreset', FIG_PASSWORD)];
    }),
    fig_scenario('REQ-IDN-06', 'unauthorized', 'Wrong passwords for one account do not lock another', function() {
        fig_lockout_like_new_system();
        fig_user('gmvictim');
        fig_user('gmother');
        for ($i = 0; $i < 5; $i++) {
            fig_login('gmvictim', 'Wrong-pass-12!');
        }
        return ['login' => fig_login('gmother', FIG_PASSWORD)];
    }),

    // REQ-IDN-07 password policy (with the new system's settings)
    fig_scenario('REQ-IDN-07', 'normal', 'A 12-character password with digit, lower, upper and symbol is accepted', function() {
        return fig_policy('Golden-pass1');
    }),
    fig_scenario('REQ-IDN-07', 'boundary', 'The same kind of password with 11 characters is refused', function() {
        return fig_policy('Golden-pas1');
    }),
    fig_scenario('REQ-IDN-07', 'invalid', 'A long password without a symbol is refused', function() {
        return fig_policy('Goldenpassword12');
    }),
    fig_scenario('REQ-IDN-07', 'unauthorized', 'A student may not create accounts', function() {
        $u = fig_user('gmstudent');
        return ['allowed' => has_capability('moodle/user:create', context_system::instance(), $u)];
    }),
];
