<?php
require_once($CFG->dirroot . '/lib/other.php');
// the_fn() in a comment is not a call
$x = the_fn();
other_fn();
$r = $DB->get_record('assign', ['id' => 1]);
