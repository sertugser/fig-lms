<?php
function the_fn() {
    global $DB;
    return $DB->get_records_sql("SELECT * FROM {user} WHERE {NAME} = 1");
}
