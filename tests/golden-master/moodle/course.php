<?php
// Course and enrolment (REQ-CRS-01..08, -12..15, docs/srs/modules/course.md, scenario table at the end of that file).
// The new system's side is CourseRulesGoldenMasterTest.

defined('MOODLE_INTERNAL') || die();

require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/enrol/manual/externallib.php');
require_once($CFG->libdir . '/enrollib.php');
require_once($CFG->dirroot . '/group/lib.php');

/** A category of its own for the scenario. */
function fig_category(string $name, array $extra = []): core_course_category {
    return core_course_category::create(['name' => $name] + $extra);
}

/**
 * Creates a course with Moodle's create_course() (as course/edit.php and the web service do; the test generator would
 * fill in values itself). Returns ['created' => true] or the error code.
 */
function fig_create_course(array $data): array {
    try {
        $course = create_course((object) ($data + ['fullname' => 'Golden ' . ($data['shortname'] ?? ''),
            'startdate' => usergetmidnight(time())]));
        return ['created' => true, 'course' => $course];
    } catch (dml_missing_record_exception $e) {
        return ['created' => false, 'error' => 'unknowncategory'];
    } catch (moodle_exception $e) {
        return ['created' => false, 'error' => $e->errorcode];
    }
}

function fig_created(array $result): array {
    unset($result['course']);
    return $result;
}

/** May $user create a course in $category (moodle/course:create in the category)? */
function fig_may_create_course(stdClass $user, core_course_category $category): bool {
    return has_capability('moodle/course:create', $category->get_context(), $user);
}

/** Creates a category; returns ['created' => true] or the error code. */
function fig_create_category(array $data): array {
    try {
        fig_category($data['name'], $data);
        return ['created' => true];
    } catch (moodle_exception $e) {
        return ['created' => false, 'error' => $e->errorcode];
    }
}

/** Manual enrolment through the web service function, as $caller (checks enrol/manual:enrol and assignable roles). */
function fig_ws_enrol(stdClass $caller, stdClass $user, stdClass $course, string $role): array {
    global $DB;
    fig_as($caller);
    try {
        enrol_manual_external::enrol_users([['roleid' => $DB->get_field('role', 'id', ['shortname' => $role]),
            'userid' => $user->id, 'courseid' => $course->id]]);
        return ['enrolled' => true];
    } catch (moodle_exception $e) {
        return ['enrolled' => false, 'error' => $e->errorcode];
    }
}

/** Is $user's enrolment in $course active (is_enrolled(..., onlyactive))? */
function fig_active(stdClass $user, stdClass $course): bool {
    return is_enrolled(context_course::instance($course->id), $user, '', true);
}

/** The self enrolment instance of $course, enabled, with $settings. */
function fig_self_instance(stdClass $course, array $settings = []): stdClass {
    global $DB;
    $instance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'self'], '*', MUST_EXIST);
    foreach ($settings + ['status' => ENROL_INSTANCE_ENABLED, 'customint6' => 1] as $field => $value) {
        $instance->$field = $value;
    }
    $DB->update_record('enrol', $instance);
    return $DB->get_record('enrol', ['id' => $instance->id]);
}

/**
 * $user tries to enrol themself, as enrol/self does: can_self_enrol(), then the enrolment key check of the enrolment
 * form, then enrol_self(). Returns ['enrolled' => true] or the refusal as the Moodle string key.
 */
function fig_self_enrol(stdClass $user, stdClass $instance, ?string $key = null): array {
    global $DB;
    fig_as($user);
    $plugin = enrol_get_plugin('self');
    $instance = $DB->get_record('enrol', ['id' => $instance->id]);
    $result = $plugin->can_self_enrol($instance, true);
    if ($result !== true) {
        return ['enrolled' => false, 'error' => fig_self_reason((string) $result, $instance)];
    }
    if ($instance->password !== '' && $instance->password !== null && $key !== $instance->password) {
        return ['enrolled' => false, 'error' => 'passwordinvalid'];
    }
    $plugin->enrol_self($instance, (object) ['enrolpassword' => $key]);
    $ue = $DB->get_record('user_enrolments', ['enrolid' => $instance->id, 'userid' => $user->id], '*', MUST_EXIST);
    return ['enrolled' => true, 'days' => $ue->timeend ? round(($ue->timeend - $ue->timestart) / DAYSECS, 2) : null];
}

/** The string key of a can_self_enrol() refusal. */
function fig_self_reason(string $message, stdClass $instance): string {
    $known = [
        'canntenrol' => get_string('canntenrol', 'enrol_self'),
        'maxenrolledreached' => get_string('maxenrolledreached', 'enrol_self'),
        'canntenrolearly' => get_string('canntenrolearly', 'enrol_self', userdate($instance->enrolstartdate)),
        'canntenrollate' => get_string('canntenrollate', 'enrol_self', userdate($instance->enrolenddate)),
    ];
    foreach ($known as $key => $text) {
        if ($message === $text) {
            return $key;
        }
    }
    if (strpos($message, get_string('noguestaccess', 'enrol')) === 0) {
        return 'noguestaccess';
    }
    return $message;
}

/**
 * create_course() as course/edit.php calls it: with the defaults the course form fills in from moodlecourse/* (without
 * the form, create_course() makes no sections at all).
 */
function fig_form_course(string $shortname, array $data = []): stdClass {
    $config = get_config('moodlecourse');
    return create_course((object) ($data + [
        'fullname' => 'Golden ' . $shortname, 'shortname' => $shortname,
        'category' => core_course_category::get_default()->id, 'startdate' => usergetmidnight(time()),
        'format' => $config->format, 'numsections' => $config->numsections, 'newsitems' => $config->newsitems,
        'showactivitydates' => $config->showactivitydates, 'enablecompletion' => $config->enablecompletion,
        'groupmode' => $config->groupmode, 'groupmodeforce' => $config->groupmodeforce, 'lang' => '',
    ]));
}

/** The settings of REQ-CRS-12 as both sides report them. */
function fig_course_settings(stdClass $course): array {
    global $DB;
    $c = $DB->get_record('course', ['id' => $course->id], '*', MUST_EXIST);
    return ['format' => $c->format, 'sections' => $DB->count_records('course_sections', ['course' => $c->id]) - 1,
        'newsItems' => (int) $c->newsitems, 'lang' => (string) $c->lang, 'showActivityDates' => (bool) $c->showactivitydates,
        'completion' => (bool) $c->enablecompletion, 'groupMode' => (int) $c->groupmode];
}

/** update_course() as course/edit.php calls it; returns ['updated' => true] or the error code. */
function fig_update_course(stdClass $course, array $data): array {
    try {
        update_course((object) ($data + ['id' => $course->id]));
        return ['updated' => true];
    } catch (moodle_exception $e) {
        return ['updated' => false, 'error' => $e->errorcode];
    }
}

/** Can $user see section $section of $course (modinfo's uservisible)? */
function fig_section_visible(stdClass $course, int $section, stdClass $user): bool {
    return (bool) get_fast_modinfo($course->id, $user->id)->get_section_info($section)->uservisible;
}

/** How many students $user may see in an activity of $course with the course's (forced) group mode. */
function fig_students_seen(cm_info $cm, stdClass $user): int {
    $seen = [];
    foreach (groups_get_activity_allowed_groups($cm, $user->id) as $group) {
        foreach (groups_get_members($group->id) as $member) {
            if (user_has_role_assignment($member->id, 5, context_course::instance($cm->course)->id)) {
                $seen[$member->id] = true;
            }
        }
    }
    return count($seen);
}

/** The course's tags as Moodle stores them, lower case and sorted. */
function fig_tags(stdClass $course): array {
    $tags = array_map('core_text::strtolower', array_values(core_tag_tag::get_item_tags_array('core', 'course', $course->id)));
    sort($tags);
    return $tags;
}

return [
    // REQ-CRS-01 course identity
    fig_scenario('REQ-CRS-01', 'normal', 'Admin creates a course in a category', function() {
        $cat = fig_category('GM Engineering');
        return fig_created(fig_create_course(['shortname' => 'GMVER1', 'category' => $cat->id]));
    }),
    fig_scenario('REQ-CRS-01', 'boundary', 'Short names are case-sensitive and empty ID numbers may repeat', function() {
        $cat = fig_category('GM Engineering');
        fig_create_course(['shortname' => 'GMCASE', 'category' => $cat->id]);
        return [
            'lowerCaseNextToUpperCase' => fig_create_course(['shortname' => 'gmcase', 'category' => $cat->id])['created'],
            'firstEmptyIdnumber' => fig_create_course(['shortname' => 'GMNOID1', 'idnumber' => '', 'category' => $cat->id])['created'],
            'secondEmptyIdnumber' => fig_create_course(['shortname' => 'GMNOID2', 'idnumber' => '', 'category' => $cat->id])['created'],
        ];
    }),
    fig_scenario('REQ-CRS-01', 'invalid', 'Taken short name, taken ID number and unknown category are refused', function() {
        $cat = fig_category('GM Engineering');
        fig_create_course(['shortname' => 'GMDUP', 'idnumber' => 'GMDUPID', 'category' => $cat->id]);
        return [
            'takenShortname' => fig_created(fig_create_course(['shortname' => 'GMDUP', 'category' => $cat->id])),
            'takenIdnumber' => fig_created(fig_create_course(['shortname' => 'GMDUP2', 'idnumber' => 'GMDUPID', 'category' => $cat->id])),
            'unknownCategory' => fig_created(fig_create_course(['shortname' => 'GMDUP3', 'category' => 999999])),
        ];
    }),
    fig_scenario('REQ-CRS-01', 'unauthorized', 'Student and teacher may not create courses', function() {
        $cat = fig_category('GM Engineering');
        $c = fig_course('GMCRS1');
        $student = fig_user('gmstudent');
        $teacher = fig_user('gmteacher');
        fig_enrol($student, $c);
        fig_enrol($teacher, $c, 'editingteacher');
        return ['student' => fig_may_create_course($student, $cat), 'teacher' => fig_may_create_course($teacher, $cat)];
    }),

    // REQ-CRS-02 course dates
    fig_scenario('REQ-CRS-02', 'normal', 'A course without an end date is created', function() {
        $cat = fig_category('GM Engineering');
        return fig_created(fig_create_course(['shortname' => 'GMDATE1', 'category' => $cat->id, 'enddate' => 0]));
    }),
    fig_scenario('REQ-CRS-02', 'boundary', 'End date equal to the start date is accepted', function() {
        $cat = fig_category('GM Engineering');
        $start = usergetmidnight(time());
        return fig_created(fig_create_course(['shortname' => 'GMDATE2', 'category' => $cat->id, 'startdate' => $start,
            'enddate' => $start]));
    }),
    fig_scenario('REQ-CRS-02', 'invalid', 'End before start, and an end without a start, are refused', function() {
        $cat = fig_category('GM Engineering');
        $start = usergetmidnight(time());
        return [
            'endBeforeStart' => fig_created(fig_create_course(['shortname' => 'GMDATE3', 'category' => $cat->id,
                'startdate' => $start, 'enddate' => $start - 1])),
            'endWithoutStart' => fig_created(fig_create_course(['shortname' => 'GMDATE4', 'category' => $cat->id,
                'startdate' => 0, 'enddate' => $start])),
        ];
    }),
    fig_scenario('REQ-CRS-02', 'unauthorized', 'An editing teacher may not create a course, with any dates', function() {
        $cat = fig_category('GM Engineering');
        $c = fig_course('GMDATE5');
        $teacher = fig_user('gmteacher');
        fig_enrol($teacher, $c, 'editingteacher');
        return ['allowed' => fig_may_create_course($teacher, $cat)];
    }),

    // REQ-CRS-03 what a new course gets
    fig_scenario('REQ-CRS-03', 'normal', 'A new course has manual enrolment enabled, guest and self disabled', function() {
        global $DB;
        $cat = fig_category('GM Engineering');
        $course = fig_create_course(['shortname' => 'GMNEW1', 'category' => $cat->id])['course'];
        $methods = [];
        foreach ($DB->get_records('enrol', ['courseid' => $course->id], 'enrol') as $e) {
            $methods[$e->enrol] = (int) $e->status === ENROL_INSTANCE_ENABLED;
        }
        return ['methods' => $methods];
    }),
    fig_scenario('REQ-CRS-03', 'boundary', 'A course created in a hidden category is hidden', function() {
        $cat = fig_category('GM Hidden', ['visible' => 0]);
        $course = fig_create_course(['shortname' => 'GMNEW2', 'category' => $cat->id])['course'];
        return ['visible' => (bool) $course->visible];
    }),
    fig_scenario('REQ-CRS-03', 'invalid', 'A visibility given explicitly is kept, even in a hidden category', function() {
        $cat = fig_category('GM Hidden', ['visible' => 0]);
        $course = fig_create_course(['shortname' => 'GMNEW3', 'category' => $cat->id, 'visible' => 1])['course'];
        return ['visible' => (bool) $course->visible];
    }),
    fig_scenario('REQ-CRS-03', 'unauthorized', 'Student and teacher have no moodle/course:create in a category', function() {
        $cat = fig_category('GM Engineering');
        $c = fig_course('GMNEW4');
        $student = fig_user('gmstudent');
        $teacher = fig_user('gmteacher');
        fig_enrol($student, $c);
        fig_enrol($teacher, $c, 'editingteacher');
        return ['student' => fig_may_create_course($student, $cat), 'teacher' => fig_may_create_course($teacher, $cat)];
    }),

    // REQ-CRS-04 categories
    fig_scenario('REQ-CRS-04', 'normal', 'A subcategory has depth 2 and the path parent/child', function() {
        $parent = fig_category('GM Parent');
        $child = fig_category('GM Child', ['parent' => $parent->id]);
        return ['depth' => (int) $child->depth, 'pathIsParentThenChild' => $child->path === "/{$parent->id}/{$child->id}"];
    }),
    fig_scenario('REQ-CRS-04', 'boundary', 'A 255-character name is accepted, 256 characters are refused', function() {
        return [
            'name255' => fig_create_category(['name' => str_repeat('a', 255)]),
            'name256' => fig_create_category(['name' => str_repeat('a', 256)]),
        ];
    }),
    fig_scenario('REQ-CRS-04', 'invalid', 'Empty name, taken ID number and a move under the own child are refused', function() {
        fig_category('GM Taken', ['idnumber' => 'GM-ENG']);
        $parent = fig_category('GM Parent');
        $child = fig_category('GM Child', ['parent' => $parent->id]);
        try {
            $parent->change_parent($child);
            $move = ['moved' => true];
        } catch (moodle_exception $e) {
            $move = ['moved' => false, 'error' => $e->errorcode];
        }
        return [
            'emptyName' => fig_create_category(['name' => '']),
            'takenIdnumber' => fig_create_category(['name' => 'GM Other', 'idnumber' => 'GM-ENG']),
            'moveUnderOwnChild' => $move,
        ];
    }),
    fig_scenario('REQ-CRS-04', 'unauthorized', 'An editing teacher may not manage categories', function() {
        $cat = fig_category('GM Engineering');
        $c = fig_course('GMCAT1', ['category' => $cat->id]);
        $teacher = fig_user('gmteacher');
        fig_enrol($teacher, $c, 'editingteacher');
        return ['allowed' => has_capability('moodle/category:manage', $cat->get_context(), $teacher)];
    }),

    // REQ-CRS-05 enrolling a user
    fig_scenario('REQ-CRS-05', 'normal', 'Manual enrolment as student gives an active enrolment and the student role', function() {
        $c = fig_course('GMENROL1');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        $roles = array_values(array_map(fn($r) => $r->shortname, get_user_roles(context_course::instance($c->id), $u->id, false)));
        return ['active' => fig_active($u, $c), 'roles' => $roles];
    }),
    fig_scenario('REQ-CRS-05', 'boundary', 'Enrolling the same user twice keeps one enrolment', function() {
        global $DB;
        $c = fig_course('GMENROL2');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c);
        fig_enrol($u, $c);
        $manual = $DB->get_record('enrol', ['courseid' => $c->id, 'enrol' => 'manual'], '*', MUST_EXIST);
        return ['enrolments' => $DB->count_records('user_enrolments', ['enrolid' => $manual->id, 'userid' => $u->id])];
    }),
    fig_scenario('REQ-CRS-05', 'invalid', 'Enrolling into a course that does not exist is refused', function() {
        $u = fig_user('gmstudent');
        return ['enrolled' => fig_ws_enrol(get_admin(), $u, (object) ['id' => 999999], 'student')['enrolled']];
    }),
    fig_scenario('REQ-CRS-05', 'unauthorized', 'A student may not enrol another user', function() {
        $c = fig_course('GMENROL4');
        $student = fig_user('gmstudent');
        fig_enrol($student, $c);
        $other = fig_user('gmother');
        return fig_ws_enrol($student, $other, $c, 'student');
    }),

    // REQ-CRS-06 active enrolment
    fig_scenario('REQ-CRS-06', 'normal', 'An enrolment from yesterday until tomorrow is active', function() {
        $c = fig_course('GMACT1');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c, 'student', ['timestart' => time() - DAYSECS, 'timeend' => time() + DAYSECS]);
        return ['active' => fig_active($u, $c)];
    }),
    fig_scenario('REQ-CRS-06', 'boundary', 'Starting tomorrow, or ended yesterday, is not active', function() {
        $c = fig_course('GMACT2');
        $future = fig_user('gmfuture');
        $past = fig_user('gmpast');
        fig_enrol($future, $c, 'student', ['timestart' => time() + DAYSECS]);
        fig_enrol($past, $c, 'student', ['timestart' => time() - 2 * DAYSECS, 'timeend' => time() - DAYSECS]);
        return ['startsTomorrow' => fig_active($future, $c), 'endedYesterday' => fig_active($past, $c)];
    }),
    fig_scenario('REQ-CRS-06', 'invalid', 'An enrolment that ends before it starts is never active', function() {
        $c = fig_course('GMACT3');
        $u = fig_user('gmstudent');
        fig_enrol($u, $c, 'student', ['timestart' => time() + DAYSECS, 'timeend' => time() - DAYSECS]);
        return ['active' => fig_active($u, $c)];
    }),
    fig_scenario('REQ-CRS-06', 'unauthorized', 'A suspended enrolment, or one of a disabled method, is not active', function() {
        global $DB;
        $c = fig_course('GMACT4');
        $suspended = fig_user('gmsuspended');
        fig_enrol($suspended, $c, 'student', ['status' => ENROL_USER_SUSPENDED]);
        $self = fig_user('gmself');
        $instance = fig_self_instance($c);
        fig_self_enrol($self, $instance);
        \core\session\manager::set_user(get_admin());
        $DB->set_field('enrol', 'status', ENROL_INSTANCE_DISABLED, ['id' => $instance->id]);
        return ['suspended' => fig_active($suspended, $c), 'methodDisabled' => fig_active($self, $c)];
    }),

    // REQ-CRS-07 teacher assignment
    fig_scenario('REQ-CRS-07', 'normal', 'An editing teacher is a course contact, a student is not', function() {
        $c = fig_course('GMTCH1');
        $teacher = fig_user('gmteacher');
        $student = fig_user('gmstudent');
        fig_enrol($teacher, $c, 'editingteacher');
        fig_enrol($student, $c);
        $contacts = array_keys((new core_course_list_element(get_course($c->id)))->get_course_contacts());
        return ['teacherIsContact' => in_array($teacher->id, $contacts), 'studentIsContact' => in_array($student->id, $contacts)];
    }),
    fig_scenario('REQ-CRS-07', 'boundary', 'An editing teacher may assign exactly non-editing teacher and student', function() {
        $c = fig_course('GMTCH2');
        $teacher = fig_user('gmteacher');
        fig_enrol($teacher, $c, 'editingteacher');
        $roles = array_values(get_assignable_roles(context_course::instance($c->id), ROLENAME_SHORT, false, $teacher));
        sort($roles);
        return ['assignable' => $roles];
    }),
    fig_scenario('REQ-CRS-07', 'invalid', 'An editing teacher may not enrol someone as editing teacher', function() {
        $c = fig_course('GMTCH3');
        $teacher = fig_user('gmteacher');
        fig_enrol($teacher, $c, 'editingteacher');
        return fig_ws_enrol($teacher, fig_user('gmother'), $c, 'editingteacher');
    }),
    fig_scenario('REQ-CRS-07', 'unauthorized', 'A student may not enrol a teacher', function() {
        $c = fig_course('GMTCH4');
        $student = fig_user('gmstudent');
        fig_enrol($student, $c);
        return fig_ws_enrol($student, fig_user('gmother'), $c, 'teacher');
    }),

    // REQ-CRS-08 self enrolment
    fig_scenario('REQ-CRS-08', 'normal', 'Self enrolment with a 30-day period ends 30 days after it starts', function() {
        $c = fig_course('GMSELF1');
        $instance = fig_self_instance($c, ['enrolperiod' => 30 * DAYSECS]);
        return fig_self_enrol(fig_user('gmstudent'), $instance);
    }),
    fig_scenario('REQ-CRS-08', 'boundary', 'With at most 2 users the second may enrol, the third may not', function() {
        $c = fig_course('GMSELF2');
        $instance = fig_self_instance($c, ['customint3' => 2]);
        fig_self_enrol(fig_user('gmfirst'), $instance);
        return ['second' => fig_self_enrol(fig_user('gmsecond'), $instance),
            'third' => fig_self_enrol(fig_user('gmthird'), $instance)];
    }),
    fig_scenario('REQ-CRS-08', 'invalid', 'Wrong key, too early, too late, no new enrolments, already enrolled', function() {
        $results = [];
        $c = fig_course('GMSELF3A');
        $results['wrongKey'] = fig_self_enrol(fig_user('gmkey'), fig_self_instance($c, ['password' => 'golden-key']), 'wrong');
        $c = fig_course('GMSELF3B');
        $results['beforeStart'] = fig_self_enrol(fig_user('gmearly'), fig_self_instance($c, ['enrolstartdate' => time() + DAYSECS]));
        $c = fig_course('GMSELF3C');
        $results['afterEnd'] = fig_self_enrol(fig_user('gmlate'), fig_self_instance($c, ['enrolenddate' => time() - DAYSECS]));
        $c = fig_course('GMSELF3D');
        $results['newEnrolmentsOff'] = fig_self_enrol(fig_user('gmoff'), fig_self_instance($c, ['customint6' => 0]));
        $c = fig_course('GMSELF3E');
        $instance = fig_self_instance($c);
        $twice = fig_user('gmtwice');
        fig_self_enrol($twice, $instance);
        $results['alreadyEnrolled'] = fig_self_enrol($twice, $instance);
        return $results;
    }),
    fig_scenario('REQ-CRS-08', 'unauthorized', 'Someone who is not logged in (the guest) may not enrol', function() {
        $c = fig_course('GMSELF4');
        $result = fig_self_enrol(guest_user(), fig_self_instance($c));
        return ['enrolled' => $result['enrolled']];
    }),

    // REQ-CRS-12 the rest of the course settings form
    fig_scenario('REQ-CRS-12', 'normal', 'Settings given when the course is added are kept', function() {
        return fig_course_settings(fig_form_course('GMSET1', ['format' => 'weeks', 'numsections' => 3, 'newsitems' => 3,
            'lang' => 'en', 'showactivitydates' => 0, 'enablecompletion' => 0, 'groupmode' => SEPARATEGROUPS]));
    }),
    fig_scenario('REQ-CRS-12', 'boundary', 'Without settings a course gets the form defaults; 0 announcements and 0 sections are allowed', function() {
        return ['defaults' => fig_course_settings(fig_form_course('GMSET2')),
            'none' => fig_course_settings(fig_form_course('GMSET2B', ['newsitems' => 0, 'numsections' => 0]))];
    }),
    fig_scenario('REQ-CRS-12', 'invalid', 'Editing a course to a taken short name, or an end before its start, is refused', function() {
        fig_form_course('GMSET3TAKEN');
        $c = fig_form_course('GMSET3');
        return ['takenShortname' => fig_update_course($c, ['shortname' => 'GMSET3TAKEN']),
            'endBeforeStart' => fig_update_course($c, ['startdate' => usergetmidnight(time()), 'enddate' => usergetmidnight(time()) - DAYSECS])];
    }),
    fig_scenario('REQ-CRS-12', 'unauthorized', 'A student and a non-editing teacher may not change the course settings', function() {
        $c = fig_course('GMSET4');
        $student = fig_user('gmstudent');
        $teacher = fig_user('gmteacher');
        fig_enrol($student, $c);
        fig_enrol($teacher, $c, 'teacher');
        $context = context_course::instance($c->id);
        return ['student' => has_capability('moodle/course:update', $context, $student),
            'nonEditingTeacher' => has_capability('moodle/course:update', $context, $teacher)];
    }),

    // REQ-CRS-13 course sections
    fig_scenario('REQ-CRS-13', 'normal', 'A course added with 2 sections has sections 0 to 2, and a section keeps its new name', function() {
        global $DB;
        $c = fig_form_course('GMSEC1', ['numsections' => 2]);
        course_update_section($c, $DB->get_record('course_sections', ['course' => $c->id, 'section' => 1]), ['name' => 'Week one']);
        return ['sections' => $DB->count_records('course_sections', ['course' => $c->id]),
            'name' => $DB->get_field('course_sections', 'name', ['course' => $c->id, 'section' => 1])];
    }),
    fig_scenario('REQ-CRS-13', 'boundary', 'A hidden section is invisible to a student and visible to the editing teacher', function() {
        global $DB;
        $c = fig_form_course('GMSEC2', ['numsections' => 2]);
        $student = fig_user('gmstudent');
        $teacher = fig_user('gmteacher');
        fig_enrol($student, $c);
        fig_enrol($teacher, $c, 'editingteacher');
        course_update_section($c, $DB->get_record('course_sections', ['course' => $c->id, 'section' => 1]), ['visible' => 0]);
        return ['studentSees' => fig_section_visible($c, 1, $student), 'teacherSees' => fig_section_visible($c, 1, $teacher)];
    }),
    fig_scenario('REQ-CRS-13', 'invalid', 'The last section is not deleted while an activity is in it', function() {
        $c = fig_form_course('GMSEC3', ['numsections' => 2]);
        fig_gen()->create_module('assign', ['course' => $c->id, 'section' => 2]);
        return ['deleted' => course_delete_section($c, 2, false)];
    }),
    fig_scenario('REQ-CRS-13', 'unauthorized', 'A student and a non-editing teacher may not edit sections', function() {
        $c = fig_course('GMSEC4');
        $student = fig_user('gmstudent');
        $teacher = fig_user('gmteacher');
        fig_enrol($student, $c);
        fig_enrol($teacher, $c, 'teacher');
        $context = context_course::instance($c->id);
        return ['student' => has_capability('moodle/course:update', $context, $student),
            'nonEditingTeacher' => has_capability('moodle/course:update', $context, $teacher)];
    }),

    // REQ-CRS-14 groups
    fig_scenario('REQ-CRS-14', 'normal', 'A group gets two enrolled members', function() {
        $c = fig_course('GMGRP1');
        $group = groups_create_group((object) ['courseid' => $c->id, 'name' => 'GM Team']);
        foreach (['gmfirst', 'gmsecond'] as $name) {
            $user = fig_user($name);
            fig_enrol($user, $c);
            groups_add_member($group, $user->id);
        }
        return ['members' => count(groups_get_members($group))];
    }),
    fig_scenario('REQ-CRS-14', 'boundary', 'Separate groups: a non-editing teacher sees their group, the editing teacher everyone', function() {
        global $DB;
        $c = fig_course('GMGRP2', ['groupmode' => SEPARATEGROUPS, 'groupmodeforce' => 1]);
        $a = groups_create_group((object) ['courseid' => $c->id, 'name' => 'GM A']);
        $b = groups_create_group((object) ['courseid' => $c->id, 'name' => 'GM B']);
        foreach (['gmone' => $a, 'gmtwo' => $a, 'gmthree' => $b] as $name => $group) {
            $student = fig_user($name);
            fig_enrol($student, $c);
            groups_add_member($group, $student->id);
        }
        $teacher = fig_user('gmteacher');
        fig_enrol($teacher, $c, 'teacher');
        groups_add_member($a, $teacher->id);
        $editing = fig_user('gmediting');
        fig_enrol($editing, $c, 'editingteacher');
        $assign = fig_gen()->create_module('assign', ['course' => $c->id]);
        $cm = get_fast_modinfo($c->id)->get_cm($assign->cmid);
        return ['nonEditingTeacherSees' => fig_students_seen($cm, $teacher), 'editingTeacherSees' => fig_students_seen($cm, $editing)];
    }),
    fig_scenario('REQ-CRS-14', 'invalid', 'Someone who is not a participant cannot become a member', function() {
        $c = fig_course('GMGRP3');
        $group = groups_create_group((object) ['courseid' => $c->id, 'name' => 'GM Team']);
        return ['added' => groups_add_member($group, fig_user('gmoutsider')->id)];
    }),
    fig_scenario('REQ-CRS-14', 'unauthorized', 'A student and a non-editing teacher may not manage groups', function() {
        $c = fig_course('GMGRP4');
        $student = fig_user('gmstudent');
        $teacher = fig_user('gmteacher');
        fig_enrol($student, $c);
        fig_enrol($teacher, $c, 'teacher');
        $context = context_course::instance($c->id);
        return ['student' => has_capability('moodle/course:managegroups', $context, $student),
            'nonEditingTeacher' => has_capability('moodle/course:managegroups', $context, $teacher)];
    }),

    // REQ-CRS-15 role names and tags
    fig_scenario('REQ-CRS-15', 'normal', 'A renamed editing teacher role is the role of the course contact', function() {
        global $DB;
        $c = fig_course('GMROLE1');
        $teacher = fig_user('gmteacher');
        fig_enrol($teacher, $c, 'editingteacher');
        save_local_role_names($c->id, ['role_' . $DB->get_field('role', 'id', ['shortname' => 'editingteacher']) => 'Instructor']);
        $contacts = (new core_course_list_element(get_course($c->id)))->get_course_contacts();
        return ['contactRole' => reset($contacts)['rolename']];
    }),
    fig_scenario('REQ-CRS-15', 'boundary', 'Tags that differ only in case are one tag; blank ones are dropped', function() {
        $c = fig_course('GMTAG2');
        core_tag_tag::set_item_tags('core', 'course', $c->id, context_course::instance($c->id), ['ai', 'AI', ' data ', ' ']);
        return ['tags' => fig_tags($c)];
    }),
    fig_scenario('REQ-CRS-15', 'invalid', 'A tag longer than 255 characters is cut to 255', function() {
        $c = fig_course('GMTAG3');
        core_tag_tag::set_item_tags('core', 'course', $c->id, context_course::instance($c->id), [str_repeat('x', 300)]);
        return ['lengths' => array_map('core_text::strlen', fig_tags($c))];
    }),
    fig_scenario('REQ-CRS-15', 'unauthorized', 'A student may not rename roles or tag the course', function() {
        $c = fig_course('GMTAG4');
        $student = fig_user('gmstudent');
        fig_enrol($student, $c);
        $context = context_course::instance($c->id);
        return ['renameRoles' => has_capability('moodle/course:renameroles', $context, $student),
            'tag' => has_capability('moodle/course:tag', $context, $student)];
    }),
];
