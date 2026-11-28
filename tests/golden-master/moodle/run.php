<?php
// Moodle side of the golden master rule scenarios: runs the scenarios of one module on the real Moodle 5.3.1 and
// prints what Moodle did, as JSON. Every scenario runs in its own database transaction, which is rolled back, so
// the sample data is never changed.
//
//   docker compose -f infra/docker-compose.yml exec -T -u www-data moodle php /opt/fig/golden/run.php identity
//
// tests/golden-master (FetchRules) calls this and saves the result in snapshots/rules/<module>.json.

define('CLI_SCRIPT', true);
require('/var/www/moodle/config.php');
require_once($CFG->libdir . '/clilib.php');
require_once(__DIR__ . '/lib.php');

$module = $argv[1] ?? '';
if (!preg_match('/^[a-z]+$/', $module) || !is_file(__DIR__ . "/$module.php")) {
    cli_error("Usage: php run.php <module>  (a file <module>.php next to this script)");
}
$scenarios = require(__DIR__ . "/$module.php");
$results = fig_run_scenarios($scenarios);
// Moodle code (the completion cron, for example) prints progress lines; the results follow this marker.
echo "\n", FIG_RESULTS_MARKER, "\n";
echo json_encode($results, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
