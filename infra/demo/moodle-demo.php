<?php
// Moodle settings for the side-by-side demo (demo.sh and reset.sh run it inside the moodle container):
//
//   php moodle-demo.php prepare      lockout after 5 failures in 15 minutes for 15 minutes (step 1), self enrolment
//                                    in CS201 on (step 6), browsing all courses on
//   php moodle-demo.php browse-off   authenticated users may not browse all courses (step 8, MDL-85503)
//   php moodle-demo.php browse-on    back to Moodle's default
//
// The new system needs none of the lockout settings: 5 failures, 15 minutes is its default (SEC-08).

define('CLI_SCRIPT', true);
require('/var/www/moodle/config.php');
require_once($CFG->libdir . '/clilib.php');
require_once($CFG->libdir . '/enrollib.php');

$mode = $argv[1] ?? '';
$context = context_system::instance();
$viewcourselist = 'moodle/category:viewcourselist';

switch ($mode) {
    case 'prepare':
        set_config('lockoutthreshold', 5);
        set_config('lockoutwindow', 15 * 60);
        set_config('lockoutduration', 15 * 60);
        $course = $DB->get_record('course', ['shortname' => 'CS201'], '*', MUST_EXIST);
        $plugin = enrol_get_plugin('self');
        $instance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'self']);
        if (!$instance) {
            $plugin->add_instance($course, ['status' => ENROL_INSTANCE_ENABLED, 'customint6' => 1]);
        } else {
            $plugin->update_status($instance, ENROL_INSTANCE_ENABLED);
            // "Allow new self enrolments".
            $DB->set_field('enrol', 'customint6', 1, ['id' => $instance->id]);
        }
        // Moodle's default is ALLOW for the authenticated user role: a row in role_capabilities, so it is set, not removed.
        assign_capability($viewcourselist, CAP_ALLOW, $CFG->defaultuserroleid, $context->id, true);
        echo "Moodle: lockout 5 failures / 15 min, self enrolment in CS201 on, course browsing on.\n";
        break;
    case 'browse-off':
        assign_capability($viewcourselist, CAP_PREVENT, $CFG->defaultuserroleid, $context->id, true);
        echo "Moodle: course browsing off ($viewcourselist prevented for authenticated users).\n";
        break;
    case 'browse-on':
        assign_capability($viewcourselist, CAP_ALLOW, $CFG->defaultuserroleid, $context->id, true);
        echo "Moodle: course browsing on (Moodle default).\n";
        break;
    default:
        cli_error('Usage: php moodle-demo.php prepare|browse-off|browse-on');
}
$context->mark_dirty();
purge_all_caches();
