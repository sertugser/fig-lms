<?php
require_once($CFG->dirroot . '/a/lib.php');
$x = a_fn();
$t = new AThing();
$r = $DB->get_record('assign', ['id' => 1]);
$s = $DB->get_records_sql("SELECT * FROM {grade_items} WHERE courseid = ?", [2]);
core_fn();
