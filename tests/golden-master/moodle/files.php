<?php
// Files (REQ-FIL-01..06, docs/srs/modules/files.md). The new system's side is FilesRulesGoldenMasterTest.
// The files are assignment submission files (component assignsubmission_file, area submission_files, item = the
// submission), the files the new system stores too. Contents are unique per run, so no sample file is touched.

defined('MOODLE_INTERNAL') || die();

require_once($CFG->dirroot . '/mod/assign/locallib.php');
require_once($CFG->dirroot . '/repository/lib.php');
require_once($CFG->dirroot . '/repository/upload/lib.php');
require_once(__DIR__ . '/assignment.php');

/** An assignment with file submissions and $students enrolled, each with a submission row. */
function fig_file_setup(string $shortname, array $students, array $settings = []): array {
    $a = fig_assignment(fig_course($shortname), $settings + ['assignsubmission_onlinetext_enabled' => 0,
        'assignsubmission_file_enabled' => 1, 'assignsubmission_file_maxfiles' => 5]);
    $assign = fig_assign_object($a);
    $users = [];
    foreach ($students as $name) {
        $u = fig_student_in($a, 'gm' . $name);
        $users[$name] = ['user' => $u, 'submission' => $assign->get_user_submission($u->id, true)];
    }
    return ['a' => $a, 'assign' => $assign, 'users' => $users,
        'context' => context_module::instance($a['cm']->id)];
}

/** Stores $name with $content in $student's submission, replacing a file of that name (as the file plugin saves). */
function fig_store(array $s, string $student, string $name, string $content): stored_file {
    $fs = get_file_storage();
    $record = ['contextid' => $s['context']->id, 'component' => 'assignsubmission_file', 'filearea' => 'submission_files',
        'itemid' => $s['users'][$student]['submission']->id, 'filepath' => '/', 'filename' => $name];
    if ($old = $fs->get_file($record['contextid'], $record['component'], $record['filearea'], $record['itemid'], '/', $name)) {
        $old->delete();
    }
    return $fs->create_file_from_string($record, $content);
}

function fig_files_of(array $s, string $student): array {
    return array_values(get_file_storage()->get_area_files($s['context']->id, 'assignsubmission_file', 'submission_files',
        $s['users'][$student]['submission']->id, 'filename', false));
}

function fig_content_on_disk(string $hash): bool {
    return get_file_storage()->get_file_system()->is_file_readable_locally_by_hash($hash);
}

/** Bytes unique to this run. */
function fig_bytes(string $label): string {
    static $run;
    $run = $run ?? bin2hex(random_bytes(8));
    return "golden $label $run";
}

/** Moodle's upload (repository_upload, the file picker): the name the file gets, or the error. */
function fig_upload_name(string $name): array {
    global $USER;
    $tmp = tempnam(sys_get_temp_dir(), 'fig');
    file_put_contents($tmp, fig_bytes('upload'));
    $_FILES['repo_upload_file'] = ['name' => $name, 'type' => 'text/plain', 'tmp_name' => $tmp, 'error' => 0,
        'size' => filesize($tmp)];
    try {
        $repo = repository::get_instances(['type' => 'upload'])[array_key_first(repository::get_instances(['type' => 'upload']))];
        $result = $repo->process_upload('', -1, '*', '/', file_get_unused_draft_itemid());
        return ['stored' => true, 'name' => $result['file']];
    } catch (moodle_exception $e) {
        return ['stored' => false];
    } finally {
        unset($_FILES['repo_upload_file']);
        @unlink($tmp);
    }
}

/** May $viewer download $student's submission files (assignsubmission_file_pluginfile: require_login + can_view_submission)? */
function fig_may_download(array $s, ?stdClass $viewer, string $student): bool {
    // No viewer: nobody is logged in (user id 0), and require_login() refuses.
    fig_as($viewer ?? (object) ['id' => 0]);
    try {
        require_login($s['a']['course'], false, $s['a']['cm'], false, true);
        return fig_assign_object($s['a'])->can_view_submission($s['users'][$student]['user']->id);
    } catch (moodle_exception $e) {
        return false;
    } finally {
        \core\session\manager::set_user(get_admin());
    }
}

function fig_site_limit_like_new_system(): void {
    set_config('maxbytes', 20 * 1024 * 1024);
}

/** The limit the file picker gives $student (the file plugin passes the activity limit; the student cannot ignore limits). */
function fig_student_limit(array $s, string $student): int {
    $activity = (int) $s['assign']->get_submission_plugin_by_type('file')->get_config('maxsubmissionsizebytes');
    return (int) get_user_max_upload_file_size($s['context'], get_config('core', 'maxbytes'),
        (int) $s['a']['course']->maxbytes, $activity, $s['users'][$student]['user']);
}

return [
    // REQ-FIL-01 content-addressed storage
    fig_scenario('REQ-FIL-01', 'normal', 'The same bytes under two names share one stored content', function() {
        $s = fig_file_setup('GMHASH1', ['a', 'b']);
        $one = fig_store($s, 'a', 'one.txt', fig_bytes('same'));
        $two = fig_store($s, 'b', 'two.txt', fig_bytes('same'));
        return ['sameHash' => $one->get_contenthash() === $two->get_contenthash(),
            'contentOnDisk' => fig_content_on_disk($one->get_contenthash()),
            'bothRead' => $one->get_content() === fig_bytes('same') && $two->get_content() === fig_bytes('same')];
    }),
    fig_scenario('REQ-FIL-01', 'boundary', 'Bytes that differ in one character get different contents', function() {
        $s = fig_file_setup('GMHASH2', ['a']);
        $one = fig_store($s, 'a', 'one.txt', fig_bytes('x1'));
        $two = fig_store($s, 'a', 'two.txt', fig_bytes('x2'));
        return ['sameHash' => $one->get_contenthash() === $two->get_contenthash()];
    }),
    fig_scenario('REQ-FIL-01', 'invalid', 'Replacing one of two files with the same content leaves the other as it was', function() {
        $s = fig_file_setup('GMHASH3', ['a', 'b']);
        fig_store($s, 'a', 'one.txt', fig_bytes('shared'));
        fig_store($s, 'b', 'two.txt', fig_bytes('shared'));
        fig_store($s, 'a', 'one.txt', fig_bytes('changed'));
        return ['otherUnchanged' => fig_files_of($s, 'b')[0]->get_content() === fig_bytes('shared')];
    }),
    fig_scenario('REQ-FIL-01', 'unauthorized', 'Owning the same bytes does not let a student read another student\'s file', function() {
        $s = fig_file_setup('GMHASH4', ['a', 'b']);
        fig_store($s, 'a', 'mine.txt', fig_bytes('same'));
        fig_store($s, 'b', 'theirs.txt', fig_bytes('same'));
        return ['mayRead' => fig_may_download($s, $s['users']['a']['user'], 'b')];
    }),

    // REQ-FIL-02 one file per name and place
    fig_scenario('REQ-FIL-02', 'normal', 'Storing a.txt twice in the same place keeps one file with the second content', function() {
        $s = fig_file_setup('GMNAME1', ['a']);
        fig_store($s, 'a', 'a.txt', fig_bytes('first'));
        fig_store($s, 'a', 'a.txt', fig_bytes('second'));
        $files = fig_files_of($s, 'a');
        return ['files' => count($files), 'secondContent' => $files[0]->get_content() === fig_bytes('second')];
    }),
    fig_scenario('REQ-FIL-02', 'boundary', 'The same name in two places gives two files', function() {
        $s = fig_file_setup('GMNAME2', ['a', 'b']);
        fig_store($s, 'a', 'a.txt', fig_bytes('a'));
        fig_store($s, 'b', 'a.txt', fig_bytes('b'));
        return ['filesOfA' => count(fig_files_of($s, 'a')), 'filesOfB' => count(fig_files_of($s, 'b'))];
    }),
    fig_scenario('REQ-FIL-02', 'invalid', 'The database itself refuses a second row for the same name and place', function() {
        global $DB;
        $s = fig_file_setup('GMNAME3', ['a']);
        $file = fig_store($s, 'a', 'a.txt', fig_bytes('a'));
        $row = $DB->get_record('files', ['id' => $file->get_id()]);
        unset($row->id);
        try {
            $DB->insert_record('files', $row);
            return ['duplicateRejected' => false];
        } catch (dml_write_exception $e) {
            return ['duplicateRejected' => true];
        }
    }),
    fig_scenario('REQ-FIL-02', 'unauthorized', 'A student saving a.txt does not touch another student\'s a.txt', function() {
        $s = fig_file_setup('GMNAME4', ['a', 'b']);
        fig_store($s, 'b', 'a.txt', fig_bytes('theirs'));
        fig_as($s['users']['a']['user']);
        $refused = !fig_assign_object($s['a'])->can_edit_submission($s['users']['b']['user']->id, $s['users']['a']['user']->id);
        \core\session\manager::set_user(get_admin());
        fig_store($s, 'a', 'a.txt', fig_bytes('mine'));
        return ['mayEditOther' => !$refused, 'otherUnchanged' => fig_files_of($s, 'b')[0]->get_content() === fig_bytes('theirs')];
    }),

    // REQ-FIL-03 content is removed only when unused
    fig_scenario('REQ-FIL-03', 'normal', 'Deleting one of two files with the same content keeps the content', function() {
        $s = fig_file_setup('GMDEL1', ['a', 'b']);
        $one = fig_store($s, 'a', 'one.txt', fig_bytes('shared'));
        $two = fig_store($s, 'b', 'two.txt', fig_bytes('shared'));
        $one->delete();
        return ['contentOnDisk' => fig_content_on_disk($two->get_contenthash()),
            'otherReads' => fig_files_of($s, 'b')[0]->get_content() === fig_bytes('shared')];
    }),
    fig_scenario('REQ-FIL-03', 'boundary', 'Deleting the last file of a content removes the content', function() {
        $s = fig_file_setup('GMDEL2', ['a', 'b']);
        $one = fig_store($s, 'a', 'one.txt', fig_bytes('last'));
        $two = fig_store($s, 'b', 'two.txt', fig_bytes('last'));
        $hash = $two->get_contenthash();
        $one->delete();
        $two->delete();
        return ['contentOnDisk' => fig_content_on_disk($hash)];
    }),
    fig_scenario('REQ-FIL-03', 'invalid', 'Replacing a file by new bytes removes the old content when nothing else uses it', function() {
        $s = fig_file_setup('GMDEL3', ['a']);
        $old = fig_store($s, 'a', 'a.txt', fig_bytes('old'));
        $new = fig_store($s, 'a', 'a.txt', fig_bytes('new'));
        return ['oldContentOnDisk' => fig_content_on_disk($old->get_contenthash()),
            'newContentOnDisk' => fig_content_on_disk($new->get_contenthash())];
    }),
    fig_scenario('REQ-FIL-03', 'unauthorized', 'A student cannot delete another student\'s file', function() {
        $s = fig_file_setup('GMDEL4', ['a', 'b']);
        fig_store($s, 'b', 'theirs.txt', fig_bytes('theirs'));
        // Moodle offers no call that names another student's file: may a edit b's submission, and does saving a's own
        // submission leave b's file alone? (The new system's side tries to remove b's file by its id.)
        fig_as($s['users']['a']['user']);
        $mayEdit = fig_assign_object($s['a'])->can_edit_submission($s['users']['b']['user']->id, $s['users']['a']['user']->id);
        try {
            fig_ws(fn() => mod_assign_external::save_submission($s['a']['record']->id,
                ['files_filemanager' => file_get_unused_draft_itemid()]));
        } catch (moodle_exception $e) {
            // Nothing to save.
        }
        \core\session\manager::set_user(get_admin());
        return ['mayDeleteOther' => $mayEdit, 'otherFileStays' => count(fig_files_of($s, 'b')) === 1];
    }),

    // REQ-FIL-04 safe file names
    fig_scenario('REQ-FIL-04', 'normal', 'An ordinary name stays as it is', function() {
        return fig_upload_name('My report (final) 2.txt');
    }),
    fig_scenario('REQ-FIL-04', 'boundary', '../../etc/passwd becomes ....etcpasswd, forbidden characters go', function() {
        return ['path' => fig_upload_name('../../etc/passwd'), 'characters' => fig_upload_name("a<b>c:d|e\"f'g`h&i\\j.txt")];
    }),
    fig_scenario('REQ-FIL-04', 'invalid', 'The name .. is refused', function() {
        return fig_upload_name('..');
    }),
    fig_scenario('REQ-FIL-04', 'unauthorized', 'A name with a path cannot put the file outside the submission', function() {
        $s = fig_file_setup('GMSAFE4', ['a']);
        fig_as($s['users']['a']['user']);
        $draftid = file_get_unused_draft_itemid();
        $tmp = tempnam(sys_get_temp_dir(), 'fig');
        file_put_contents($tmp, fig_bytes('escape'));
        $_FILES['repo_upload_file'] = ['name' => '../../../moodledata/evil.txt', 'type' => 'text/plain', 'tmp_name' => $tmp,
            'error' => 0, 'size' => filesize($tmp)];
        $repos = repository::get_instances(['type' => 'upload']);
        $repos[array_key_first($repos)]->process_upload('', -1, '*', '/', $draftid);
        unset($_FILES['repo_upload_file']);
        @unlink($tmp);
        fig_ws(fn() => mod_assign_external::save_submission($s['a']['record']->id, ['files_filemanager' => $draftid]));
        \core\session\manager::set_user(get_admin());
        $files = fig_files_of($s, 'a');
        if ($files[0]->get_filepath() !== '/') {
            throw new coding_exception('The file left the top folder of the submission: ' . $files[0]->get_filepath());
        }
        // The new system has no folders inside an area, so only the count and the name are compared.
        return ['filesInSubmission' => count($files), 'name' => $files[0]->get_filename()];
    }),

    // REQ-FIL-05 protected download
    fig_scenario('REQ-FIL-05', 'normal', 'The owner and a teacher of the course may download', function() {
        $s = fig_file_setup('GMDL1', ['a']);
        fig_store($s, 'a', 'a.txt', fig_bytes('a'));
        return ['owner' => fig_may_download($s, $s['users']['a']['user'], 'a'),
            'teacher' => fig_may_download($s, fig_teacher_in($s['a'], 'teacher'), 'a')];
    }),
    fig_scenario('REQ-FIL-05', 'boundary', 'An owner whose enrolment is suspended may not', function() {
        $s = fig_file_setup('GMDL2', ['a']);
        fig_store($s, 'a', 'a.txt', fig_bytes('a'));
        $u = $s['users']['a']['user'];
        $manual = enrol_get_plugin('manual');
        $instance = $GLOBALS['DB']->get_record('enrol', ['courseid' => $s['a']['course']->id, 'enrol' => 'manual']);
        $manual->update_user_enrol($instance, $u->id, ENROL_USER_SUSPENDED);
        return ['owner' => fig_may_download($s, $u, 'a')];
    }),
    fig_scenario('REQ-FIL-05', 'invalid', 'A file id that does not exist is not found', function() {
        return ['found' => get_file_storage()->get_file_by_id(999999999) !== false];
    }),
    fig_scenario('REQ-FIL-05', 'unauthorized', 'Another student, a teacher of another course, and no login may not', function() {
        $s = fig_file_setup('GMDL4', ['a', 'b']);
        fig_store($s, 'a', 'a.txt', fig_bytes('a'));
        $t = fig_user('gmteacher');
        fig_enrol($t, fig_course('GMDL4B'), 'editingteacher');
        return ['otherStudent' => fig_may_download($s, $s['users']['b']['user'], 'a'),
            'teacherOfAnotherCourse' => fig_may_download($s, $t, 'a'),
            'notLoggedIn' => fig_may_download($s, null, 'a')];
    }),

    // REQ-FIL-06 upload limit (the new system's site limit, 20 MB)
    fig_scenario('REQ-FIL-06', 'normal', 'Only the site limit: 20 MB', function() {
        fig_site_limit_like_new_system();
        $s = fig_file_setup('GMMAX1', ['a'], ['assignsubmission_file_maxsizebytes' => 0]);
        return ['maxBytes' => fig_student_limit($s, 'a')];
    }),
    fig_scenario('REQ-FIL-06', 'boundary', 'An activity limit below the site limit wins; one above it does not', function() {
        fig_site_limit_like_new_system();
        $out = [];
        foreach (['below' => 1000, 'above' => 100 * 1024 * 1024] as $k => $bytes) {
            $s = fig_file_setup('GMMAX2' . $k, [$k], ['assignsubmission_file_maxsizebytes' => $bytes]);
            $out[$k] = fig_student_limit($s, $k);
        }
        return $out;
    }),
    fig_scenario('REQ-FIL-06', 'invalid', 'A file above the limit is refused', function() {
        fig_site_limit_like_new_system();
        $s = fig_file_setup('GMMAX3', ['a'], ['assignsubmission_file_maxsizebytes' => 1000]);
        fig_as($s['users']['a']['user']);
        $tmp = tempnam(sys_get_temp_dir(), 'fig');
        file_put_contents($tmp, str_repeat('x', 2000));
        $_FILES['repo_upload_file'] = ['name' => 'big.txt', 'type' => 'text/plain', 'tmp_name' => $tmp, 'error' => 0,
            'size' => 2000];
        $repos = repository::get_instances(['type' => 'upload']);
        try {
            $repos[array_key_first($repos)]->process_upload('', fig_student_limit($s, 'a'), '*', '/', file_get_unused_draft_itemid());
            $stored = true;
        } catch (moodle_exception $e) {
            $stored = false;
        } finally {
            unset($_FILES['repo_upload_file']);
            @unlink($tmp);
            \core\session\manager::set_user(get_admin());
        }
        return ['stored' => $stored];
    }),
    fig_scenario('REQ-FIL-06', 'unauthorized', 'A student may not change the activity limit', function() {
        $s = fig_file_setup('GMMAX4', ['a']);
        return ['allowed' => has_capability('moodle/course:manageactivities', $s['context'], $s['users']['a']['user'])];
    }),
];
