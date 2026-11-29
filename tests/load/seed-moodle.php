<?php
// Creates the test users of the load tests in Moodle: loaduser0001.. (password SAMPLE_USER_PASSWORD), students in
// CS101, self enrolment in MATH101 on. Running it again changes nothing. run.py seed sends it into the container:
//   docker compose -f infra/docker-compose.yml exec -T -u www-data moodle php -- 100 < tests/load/seed-moodle.php

define('CLI_SCRIPT', true);
require('/var/www/moodle/config.php');
require_once($CFG->libdir . '/clilib.php');
require_once($CFG->libdir . '/enrollib.php');
require_once($CFG->dirroot . '/user/lib.php');

$count = (int) ($argv[1] ?? 0);
$password = getenv('SAMPLE_USER_PASSWORD') ?: '';
if ($count < 1 || $password === '') {
    cli_error('Usage: php -- <number of users>, with SAMPLE_USER_PASSWORD set.');
}

\core\session\manager::set_user(get_admin());

$cs101 = $DB->get_record('course', ['shortname' => 'CS101'], '*', MUST_EXIST);
$studentrole = $DB->get_record('role', ['shortname' => 'student'], '*', MUST_EXIST);
$manual = enrol_get_plugin('manual');
$instance = $DB->get_record('enrol', ['courseid' => $cs101->id, 'enrol' => 'manual'], '*', MUST_EXIST);

$created = 0;
for ($i = 1; $i <= $count; $i++) {
    $username = sprintf('loaduser%04d', $i);
    $id = $DB->get_field('user', 'id', ['username' => $username, 'mnethostid' => $CFG->mnet_localhost_id]);
    if (!$id) {
        $id = user_create_user((object) [
            'username' => $username,
            'password' => $password,
            'firstname' => 'Load',
            'lastname' => "User $i",
            'email' => "$username@example.com",
            'auth' => 'manual',
            'confirmed' => 1,
            'mnethostid' => $CFG->mnet_localhost_id,
        ], true, false);
        $created++;
    }
    $manual->enrol_user($instance, $id, $studentrole->id);
}

$math = $DB->get_record('course', ['shortname' => 'MATH101'], '*', MUST_EXIST);
$self = enrol_get_plugin('self');
$selfinstance = $DB->get_record('enrol', ['courseid' => $math->id, 'enrol' => 'self']);
if (!$selfinstance) {
    $self->add_instance($math, ['status' => ENROL_INSTANCE_ENABLED, 'customint4' => 0, 'customint6' => 1]);
} else {
    $self->update_status($selfinstance, ENROL_INSTANCE_ENABLED);
    $DB->set_field('enrol', 'customint6', 1, ['id' => $selfinstance->id]);
}

// The guided tours open over the pages of every new user and would block the browser tests (./reset.sh restores them).
$DB->set_field('tool_usertours_tours', 'enabled', 0);
purge_all_caches();

echo "Moodle: $created test user(s) created, $count enrolled in CS101 (id {$cs101->id}), self enrolment in MATH101 on.\n";
