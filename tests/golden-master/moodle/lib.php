<?php
// Helpers for the scenario files. A scenario is
//   fig_scenario('REQ-IDN-01', 'normal', 'Correct password logs in', function() { ...; return ['login' => true]; })
// and returns a small array with the outcome in words the new system can give too (never database ids or times).
// The kind is normal, boundary, invalid or unauthorized, or bugfix for a Moodle bug the new system fixes on purpose.

defined('MOODLE_INTERNAL') || die();

require_once($CFG->libdir . '/accesslib.php');
require_once($CFG->dirroot . '/user/lib.php');

/** The password of the users the scenarios create. It passes the password policy of both systems. */
const FIG_PASSWORD = 'Golden-pass-12!';

/** run.php prints the results after this line (FetchRules looks for it). */
const FIG_RESULTS_MARKER = '=== fig golden master results ===';

function fig_scenario(string $req, string $kind, string $title, callable $run): array {
    if (!in_array($kind, ['normal', 'boundary', 'invalid', 'unauthorized', 'bugfix'], true)) {
        throw new coding_exception("Unknown scenario kind $kind");
    }
    return ['req' => $req, 'kind' => $kind, 'title' => $title, 'run' => $run];
}

/** Runs each scenario in a transaction that is rolled back, and restores $CFG, the session user and the caches. */
function fig_run_scenarios(array $scenarios): array {
    global $DB, $CFG, $PAGE, $OUTPUT;
    $results = [];
    $seen = [];
    $config = (array) $CFG;
    foreach ($scenarios as $s) {
        // Id: REQ-XXX-NN-kind, with -2, -3, ... when a rule has more than one scenario of a kind.
        $id = $s['req'] . '-' . $s['kind'];
        $seen[$id] = ($seen[$id] ?? 0) + 1;
        if ($seen[$id] > 1) {
            $id .= '-' . $seen[$id];
        }
        \core\session\manager::set_user(get_admin());
        // A fresh page, so no course of an earlier (rolled back) scenario is still set on it.
        $PAGE = new moodle_page();
        $OUTPUT = new bootstrap_renderer();
        $DB->start_delegated_transaction();
        try {
            $outcome = ($s['run'])();
        } catch (moodle_exception $e) {
            $outcome = ['exception' => $e->errorcode];
            if (getenv('FIG_DEBUG')) {
                fwrite(STDERR, $s['req'] . ' ' . $s['kind'] . ': ' . $e->getMessage() . ' ' . ($e->debuginfo ?? '') . "\n");
            }
        } catch (Throwable $e) {
            $outcome = ['exception' => get_class($e) . ': ' . $e->getMessage()];
        }
        // Roll everything back, also when the scenario left an inner transaction open (a web service function that
        // threw inside its own delegated transaction).
        $DB->force_transaction_rollback();
        foreach (array_diff_key((array) $CFG, $config) as $name => $unused) {
            unset($CFG->$name);
        }
        foreach ($config as $name => $value) {
            $CFG->$name = $value;
        }
        \core\session\manager::set_user(get_admin());
        accesslib_clear_all_caches(true);
        cache_helper::purge_all();
        $results[] = ['id' => $id, 'req' => $s['req'], 'kind' => $s['kind'], 'title' => $s['title'], 'moodle' => $outcome];
    }
    return $results;
}

function fig_gen(): testing_data_generator {
    return \core\test\phpunit\phpunit_util::get_data_generator();
}

function fig_user(string $username, array $extra = []): stdClass {
    return fig_gen()->create_user(['username' => $username, 'password' => FIG_PASSWORD, 'firstname' => ucfirst($username),
        'lastname' => 'Golden', 'email' => $username . '@example.com', 'auth' => 'manual'] + $extra);
}

function fig_course(string $shortname, array $extra = []): stdClass {
    return fig_gen()->create_course(['shortname' => $shortname, 'fullname' => 'Golden ' . $shortname,
        'enablecompletion' => 1] + $extra);
}

/** Enrols through the manual method with a project role: student, teacher (non-editing), editingteacher, manager. */
function fig_enrol(stdClass $user, stdClass $course, string $role = 'student', array $options = []): void {
    fig_gen()->enrol_user($user->id, $course->id, $role, $options['method'] ?? 'manual', $options['timestart'] ?? 0,
        $options['timeend'] ?? 0, $options['status'] ?? ENROL_USER_ACTIVE);
}

function fig_as(stdClass $user): void {
    \core\session\manager::set_user($user);
}

/** Login attempt through Moodle's own login function. */
function fig_login(string $username, string $password): bool {
    $reason = null;
    return authenticate_user_login($username, $password, false, $reason, false) !== false;
}
