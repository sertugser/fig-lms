<?php
$like = $DB->sql_like('fullname', ':n');
$text = "{NAME} is a placeholder, {1} too";
$mail = $DB->get_field('user', 'email', []);
