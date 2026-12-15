<?php
// Personal demo notes (demo-rehberi-akis-2-ve-5.txt): puts Moodle back to the start of flows 2 and 5.
// student1 is enrolled only in CS101 and has not passed it; self enrolment is on in MATH101 and CS201;
// "Enable Home" is on, so that the course list can be reached from the menu (Moodle 5.3.1's default is off).
// Runs inside the moodle container: sifirla.sh pipes it to php.
define('CLI_SCRIPT', true);
require('/var/www/moodle/config.php');
require_once($CFG->libdir . '/enrollib.php');
global $DB;
$user = $DB->get_record('user', ['username' => 'student1'], '*', MUST_EXIST);
$cs101 = $DB->get_record('course', ['shortname' => 'CS101'], '*', MUST_EXIST);
$cs201 = $DB->get_record('course', ['shortname' => 'CS201'], '*', MUST_EXIST);
$math = $DB->get_record('course', ['shortname' => 'MATH101'], '*', MUST_EXIST);
// 1. Leave CS201 and MATH101 (every enrolment method).
foreach ([$cs201, $math] as $c) {
    foreach (enrol_get_instances($c->id, false) as $inst) {
        if ($DB->record_exists('user_enrolments', ['enrolid' => $inst->id, 'userid' => $user->id])) {
            enrol_get_plugin($inst->enrol)->unenrol_user($inst, $user->id);
        }
    }
    $DB->delete_records('course_completions', ['course' => $c->id, 'userid' => $user->id]);
    $DB->delete_records('course_completion_crit_compl', ['course' => $c->id, 'userid' => $user->id]);
}
// 2. CS101 not passed: no grade, no activity or course completion (the submission stays, "submitted, not graded").
$cm = get_coursemodule_from_instance('assign', $DB->get_field('assign', 'id', ['course' => $cs101->id], MUST_EXIST), $cs101->id);
$DB->delete_records('assign_grades', ['assignment' => $cm->instance, 'userid' => $user->id]);
$DB->delete_records('course_modules_completion', ['coursemoduleid' => $cm->id, 'userid' => $user->id]);
$DB->delete_records('course_completions', ['course' => $cs101->id, 'userid' => $user->id]);
$DB->delete_records('course_completion_crit_compl', ['course' => $cs101->id, 'userid' => $user->id]);
foreach ($DB->get_records('grade_items', ['courseid' => $cs101->id]) as $item) {
    $DB->delete_records('grade_grades', ['itemid' => $item->id, 'userid' => $user->id]);
}
// 3. Self enrolment on in MATH101 and CS201.
$self = enrol_get_plugin('self');
foreach ([$math, $cs201] as $c) {
    $inst = $DB->get_record('enrol', ['courseid' => $c->id, 'enrol' => 'self']);
    if (!$inst) {
        $self->add_instance($c, ['status' => ENROL_INSTANCE_ENABLED, 'customint6' => 1]);
    } else {
        $self->update_status($inst, ENROL_INSTANCE_ENABLED);
        $DB->set_field('enrol', 'customint6', 1, ['id' => $inst->id]);
    }
}
// 4. The Home link in the primary navigation.
set_config('enablemyhome', 1);
purge_all_caches();
echo "Moodle: student1 yalnız CS101'de, CS101 geçilmedi; MATH101 ve CS201'de kendi kendine kayıt açık; Home menüde.\n";
