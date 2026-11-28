-- Moodle 5.3.1 with the sample data of infra/sample-data, as the migration reads it: only the tables and columns
-- the migration and Verify use. Written by infra/migration/make-test-fixture.py from the running Moodle of infra/.

CREATE TABLE mdl_config (
    name VARCHAR(1333),
    value TEXT
);
INSERT INTO mdl_config (name,value) VALUES
    ('siteadmins', '2'),
    ('siteguest', '1');

CREATE TABLE mdl_role (
    id BIGINT PRIMARY KEY,
    shortname VARCHAR(1333)
);
INSERT INTO mdl_role (id,shortname) VALUES
    (1, 'manager'),
    (2, 'coursecreator'),
    (3, 'editingteacher'),
    (4, 'teacher'),
    (5, 'student'),
    (6, 'guest'),
    (7, 'user'),
    (8, 'frontpage');

CREATE TABLE mdl_user (
    id BIGINT PRIMARY KEY,
    username VARCHAR(1333),
    firstname VARCHAR(1333),
    lastname VARCHAR(1333),
    email VARCHAR(1333),
    suspended SMALLINT,
    deleted SMALLINT,
    timecreated BIGINT,
    auth VARCHAR(1333),
    mnethostid BIGINT
);
INSERT INTO mdl_user (id,username,firstname,lastname,email,suspended,deleted,timecreated,auth,mnethostid) VALUES
    (1, 'guest', 'Guest user', ' ', 'root@localhost', 0, 0, 0, 'manual', 1),
    (2, 'admin', 'Admin', 'User', 'admin@example.com', 0, 0, 0, 'manual', 1),
    (3, 'teacher1', 'Ayse', 'Yilmaz', 'teacher1@example.com', 0, 0, 1795871895, 'manual', 1),
    (4, 'teacher2', 'Mehmet', 'Kaya', 'teacher2@example.com', 0, 0, 1795871895, 'manual', 1),
    (5, 'student1', 'Ali', 'Demir', 'student1@example.com', 0, 0, 1795871895, 'manual', 1),
    (6, 'student2', 'Zeynep', 'Celik', 'student2@example.com', 0, 0, 1795871895, 'manual', 1),
    (7, 'student3', 'Can', 'Sahin', 'student3@example.com', 0, 0, 1795871895, 'manual', 1),
    (8, 'student4', 'Elif', 'Arslan', 'student4@example.com', 0, 0, 1795871895, 'manual', 1),
    (9, 'student5', 'Emre', 'Dogan', 'student5@example.com', 0, 0, 1795871895, 'manual', 1);

CREATE TABLE mdl_course_categories (
    id BIGINT PRIMARY KEY,
    name VARCHAR(1333),
    idnumber VARCHAR(1333),
    parent BIGINT,
    depth BIGINT,
    sortorder BIGINT,
    visible SMALLINT,
    visibleold SMALLINT
);
INSERT INTO mdl_course_categories (id,name,idnumber,parent,depth,sortorder,visible,visibleold) VALUES
    (1, 'Category 1', NULL, 0, 1, 10000, 1, 1),
    (2, 'Engineering', 'FIG-ENG', 0, 1, 20000, 1, 1);

CREATE TABLE mdl_course (
    id BIGINT PRIMARY KEY,
    category BIGINT,
    fullname VARCHAR(1333),
    shortname VARCHAR(1333),
    idnumber VARCHAR(1333),
    startdate BIGINT,
    enddate BIGINT,
    visible SMALLINT,
    showgrades SMALLINT,
    timecreated BIGINT,
    format VARCHAR(1333)
);
INSERT INTO mdl_course (id,category,fullname,shortname,idnumber,startdate,enddate,visible,showgrades,timecreated,format) VALUES
    (1, 0, 'Fig LMS - Moodle 5.3.1 baseline', 'figmoodle', '', 0, 0, 1, 1, 1795871816, 'site'),
    (2, 2, 'Introduction to Programming', 'CS101', 'CS101', 1790550000, 1800576000, 1, 1, 1795871895, 'topics'),
    (3, 2, 'Data Structures', 'CS201', 'CS201', 1790550000, 1800576000, 1, 1, 1795871895, 'topics'),
    (4, 2, 'Discrete Mathematics', 'MATH101', 'MATH101', 1790550000, 1800576000, 1, 1, 1795871895, 'topics');

CREATE TABLE mdl_enrol (
    id BIGINT PRIMARY KEY,
    enrol VARCHAR(1333),
    courseid BIGINT,
    status BIGINT,
    roleid BIGINT,
    enrolperiod BIGINT,
    enrolstartdate BIGINT,
    enrolenddate BIGINT,
    password VARCHAR(1333),
    customint3 BIGINT,
    customint6 BIGINT
);
INSERT INTO mdl_enrol (id,enrol,courseid,status,roleid,enrolperiod,enrolstartdate,enrolenddate,password,customint3,customint6) VALUES
    (1, 'manual', 2, 0, 5, 0, 0, 0, NULL, NULL, NULL),
    (2, 'guest', 2, 1, 0, 0, 0, 0, '', NULL, NULL),
    (3, 'self', 2, 1, 5, 0, 0, 0, NULL, 0, 1),
    (4, 'manual', 3, 0, 5, 0, 0, 0, NULL, NULL, NULL),
    (5, 'guest', 3, 1, 0, 0, 0, 0, '', NULL, NULL),
    (6, 'self', 3, 1, 5, 0, 0, 0, NULL, 0, 1),
    (7, 'manual', 4, 0, 5, 0, 0, 0, NULL, NULL, NULL),
    (8, 'guest', 4, 1, 0, 0, 0, 0, '', NULL, NULL),
    (9, 'self', 4, 1, 5, 0, 0, 0, NULL, 0, 1);

CREATE TABLE mdl_user_enrolments (
    id BIGINT PRIMARY KEY,
    enrolid BIGINT,
    userid BIGINT,
    status BIGINT,
    timestart BIGINT,
    timeend BIGINT,
    timecreated BIGINT,
    modifierid BIGINT
);
INSERT INTO mdl_user_enrolments (id,enrolid,userid,status,timestart,timeend,timecreated,modifierid) VALUES
    (1, 1, 3, 0, 0, 0, 1795871895, 2),
    (2, 4, 3, 0, 0, 0, 1795871895, 2),
    (3, 7, 4, 0, 0, 0, 1795871895, 2),
    (4, 1, 5, 0, 0, 0, 1795871895, 2),
    (5, 1, 6, 0, 0, 0, 1795871895, 2),
    (6, 1, 7, 0, 0, 0, 1795871895, 2),
    (7, 1, 8, 0, 0, 0, 1795871895, 2),
    (8, 1, 9, 0, 0, 0, 1795871895, 2),
    (9, 4, 5, 0, 0, 0, 1795871895, 2),
    (10, 4, 6, 0, 0, 0, 1795871895, 2),
    (11, 4, 7, 0, 0, 0, 1795871895, 2),
    (12, 7, 8, 0, 0, 0, 1795871895, 2),
    (13, 7, 9, 0, 0, 0, 1795871895, 2);

CREATE TABLE mdl_role_assignments (
    id BIGINT PRIMARY KEY,
    roleid BIGINT,
    userid BIGINT,
    contextid BIGINT
);
INSERT INTO mdl_role_assignments (id,roleid,userid,contextid) VALUES
    (1, 3, 3, 13),
    (2, 3, 3, 14),
    (3, 3, 4, 15),
    (4, 5, 5, 13),
    (5, 5, 6, 13),
    (6, 5, 7, 13),
    (7, 5, 8, 13),
    (8, 5, 9, 13),
    (9, 5, 5, 14),
    (10, 5, 6, 14),
    (11, 5, 7, 14),
    (12, 5, 8, 15),
    (13, 5, 9, 15);

CREATE TABLE mdl_context (
    id BIGINT PRIMARY KEY,
    contextlevel BIGINT,
    instanceid BIGINT
);
INSERT INTO mdl_context (id,contextlevel,instanceid) VALUES
    (13, 50, 2),
    (14, 50, 3),
    (15, 50, 4);

CREATE TABLE mdl_grade_categories (
    id BIGINT PRIMARY KEY,
    courseid BIGINT,
    parent BIGINT,
    depth BIGINT,
    fullname VARCHAR(1333),
    aggregation BIGINT,
    keephigh BIGINT,
    droplow BIGINT,
    aggregateonlygraded SMALLINT
);
INSERT INTO mdl_grade_categories (id,courseid,parent,depth,fullname,aggregation,keephigh,droplow,aggregateonlygraded) VALUES
    (1, 2, NULL, 1, '?', 13, 0, 0, 1);

CREATE TABLE mdl_grade_items (
    id BIGINT PRIMARY KEY,
    courseid BIGINT,
    categoryid BIGINT,
    itemname VARCHAR(1333),
    itemtype VARCHAR(1333),
    itemmodule VARCHAR(1333),
    iteminstance BIGINT,
    itemnumber BIGINT,
    grademin DECIMAL(10,5),
    grademax DECIMAL(10,5),
    gradepass DECIMAL(10,5),
    aggregationcoef DECIMAL(10,5),
    hidden BIGINT,
    locked BIGINT,
    sortorder BIGINT
);
INSERT INTO mdl_grade_items (id,courseid,categoryid,itemname,itemtype,itemmodule,iteminstance,itemnumber,grademin,grademax,gradepass,aggregationcoef,hidden,locked,sortorder) VALUES
    (1, 2, NULL, NULL, 'course', NULL, 1, NULL, 0.0, 100.0, 0.0, 0.0, 0, 0, 1),
    (2, 2, 1, 'Assignment 1', 'mod', 'assign', 1, 0, 0.0, 100.0, 50.0, 0.0, 0, 0, 2);

CREATE TABLE mdl_grade_grades (
    id BIGINT PRIMARY KEY,
    itemid BIGINT,
    userid BIGINT,
    rawgrade DECIMAL(10,5),
    finalgrade DECIMAL(10,5),
    hidden BIGINT,
    locked BIGINT,
    usermodified BIGINT,
    timecreated BIGINT,
    timemodified BIGINT
);
INSERT INTO mdl_grade_grades (id,itemid,userid,rawgrade,finalgrade,hidden,locked,usermodified,timecreated,timemodified) VALUES
    (1, 2, 5, 85.0, 85.0, 0, 0, 3, NULL, 1795871895),
    (2, 1, 5, NULL, 85.0, 0, 0, NULL, NULL, 1795871895),
    (3, 2, 6, 72.0, 72.0, 0, 0, 3, NULL, 1795871895),
    (4, 1, 6, NULL, 72.0, 0, 0, NULL, NULL, 1795871895),
    (5, 2, 7, 40.0, 40.0, 0, 0, 3, NULL, 1795871895),
    (6, 1, 7, NULL, 40.0, 0, 0, NULL, NULL, 1795871895),
    (7, 2, 8, NULL, NULL, 0, 0, 8, 1795871895, NULL),
    (8, 1, 8, NULL, NULL, 0, 0, NULL, NULL, NULL);

CREATE TABLE mdl_modules (
    id BIGINT PRIMARY KEY,
    name VARCHAR(1333)
);
INSERT INTO mdl_modules (id,name) VALUES
    (1, 'assign'),
    (2, 'bigbluebuttonbn'),
    (3, 'book'),
    (4, 'choice'),
    (5, 'data'),
    (6, 'feedback'),
    (7, 'folder'),
    (8, 'forum'),
    (9, 'glossary'),
    (10, 'h5pactivity'),
    (11, 'imscp'),
    (12, 'label'),
    (13, 'lesson'),
    (14, 'lti'),
    (15, 'page'),
    (16, 'qbank'),
    (17, 'quiz'),
    (18, 'resource'),
    (19, 'scorm'),
    (20, 'subsection'),
    (21, 'url'),
    (22, 'wiki'),
    (23, 'workshop');

CREATE TABLE mdl_assign (
    id BIGINT PRIMARY KEY,
    course BIGINT,
    name VARCHAR(1333),
    intro TEXT,
    allowsubmissionsfromdate BIGINT,
    duedate BIGINT,
    cutoffdate BIGINT,
    submissiondrafts SMALLINT,
    requiresubmissionstatement SMALLINT,
    grade BIGINT,
    attemptreopenmethod VARCHAR(1333),
    maxattempts INTEGER,
    completionsubmit SMALLINT,
    teamsubmission SMALLINT,
    timemodified BIGINT
);
INSERT INTO mdl_assign (id,course,name,intro,allowsubmissionsfromdate,duedate,cutoffdate,submissiondrafts,requiresubmissionstatement,grade,attemptreopenmethod,maxattempts,completionsubmit,teamsubmission,timemodified) VALUES
    (1, 2, 'Assignment 1', 'Write a program that prints the first 20 Fibonacci numbers.', 1790550000, 1794787140, 1795391940, 1, 0, 100, 'untilpass', 1, 0, 0, 1795871895);

CREATE TABLE mdl_course_modules (
    id BIGINT PRIMARY KEY,
    course BIGINT,
    module BIGINT,
    instance BIGINT,
    completion SMALLINT,
    completiongradeitemnumber BIGINT,
    availability TEXT,
    deletioninprogress SMALLINT
);
INSERT INTO mdl_course_modules (id,course,module,instance,completion,completiongradeitemnumber,availability,deletioninprogress) VALUES
    (1, 2, 1, 1, 2, 0, NULL, 0);

CREATE TABLE mdl_assign_plugin_config (
    id BIGINT PRIMARY KEY,
    assignment BIGINT,
    plugin VARCHAR(1333),
    subtype VARCHAR(1333),
    name VARCHAR(1333),
    value TEXT
);
INSERT INTO mdl_assign_plugin_config (id,assignment,plugin,subtype,name,value) VALUES
    (1, 1, 'onlinetext', 'assignsubmission', 'enabled', '1'),
    (2, 1, 'onlinetext', 'assignsubmission', 'wordlimit', '0'),
    (3, 1, 'onlinetext', 'assignsubmission', 'wordlimitenabled', '0'),
    (4, 1, 'file', 'assignsubmission', 'enabled', '1'),
    (5, 1, 'file', 'assignsubmission', 'maxfilesubmissions', '1'),
    (6, 1, 'file', 'assignsubmission', 'maxsubmissionsizebytes', '1048576'),
    (7, 1, 'file', 'assignsubmission', 'filetypeslist', ''),
    (8, 1, 'comments', 'assignsubmission', 'enabled', '0'),
    (9, 1, 'comments', 'assignfeedback', 'enabled', '0'),
    (10, 1, 'editpdf', 'assignfeedback', 'enabled', '0'),
    (11, 1, 'offline', 'assignfeedback', 'enabled', '0'),
    (12, 1, 'file', 'assignfeedback', 'enabled', '0');

CREATE TABLE mdl_assign_submission (
    id BIGINT PRIMARY KEY,
    assignment BIGINT,
    userid BIGINT,
    attemptnumber BIGINT,
    status VARCHAR(1333),
    latest SMALLINT,
    timecreated BIGINT,
    timemodified BIGINT
);
INSERT INTO mdl_assign_submission (id,assignment,userid,attemptnumber,status,latest,timecreated,timemodified) VALUES
    (1, 1, 5, 0, 'draft', 1, 1795871895, 1795871895),
    (2, 1, 6, 0, 'draft', 1, 1795871895, 1795871895),
    (3, 1, 7, 0, 'draft', 1, 1795871895, 1795871895),
    (4, 1, 8, 0, 'draft', 1, 1795871895, 1795871895);

CREATE TABLE mdl_assignsubmission_onlinetext (
    id BIGINT PRIMARY KEY,
    submission BIGINT,
    onlinetext TEXT
);
INSERT INTO mdl_assignsubmission_onlinetext (id,submission,onlinetext) VALUES
    (1, 1, '<p>Submission of student1</p>'),
    (2, 2, '<p>Submission of student2</p>'),
    (3, 3, '<p>Submission of student3</p>'),
    (4, 4, '<p>Submission of student4</p>');

CREATE TABLE mdl_assign_grades (
    id BIGINT PRIMARY KEY,
    assignment BIGINT,
    userid BIGINT,
    attemptnumber BIGINT,
    grade DECIMAL(10,5),
    grader BIGINT,
    timemodified BIGINT
);
INSERT INTO mdl_assign_grades (id,assignment,userid,attemptnumber,grade,grader,timemodified) VALUES
    (1, 1, 5, 0, 85.0, 3, 1795871895),
    (2, 1, 6, 0, 72.0, 3, 1795871895),
    (3, 1, 7, 0, 40.0, 3, 1795871895);

CREATE TABLE mdl_assign_overrides (
    id BIGINT PRIMARY KEY,
    assignid BIGINT,
    userid BIGINT,
    groupid BIGINT,
    allowsubmissionsfromdate BIGINT,
    duedate BIGINT,
    cutoffdate BIGINT
);

CREATE TABLE mdl_assign_user_flags (
    id BIGINT PRIMARY KEY,
    assignment BIGINT,
    userid BIGINT,
    locked BIGINT,
    extensionduedate BIGINT
);

CREATE TABLE mdl_course_modules_completion (
    id BIGINT PRIMARY KEY,
    coursemoduleid BIGINT,
    userid BIGINT,
    completionstate SMALLINT,
    timemodified BIGINT
);
INSERT INTO mdl_course_modules_completion (id,coursemoduleid,userid,completionstate,timemodified) VALUES
    (1, 1, 5, 2, 1795871895),
    (2, 1, 6, 2, 1795871895),
    (3, 1, 7, 3, 1795871895);

CREATE TABLE mdl_course_completion_criteria (
    id BIGINT PRIMARY KEY,
    course BIGINT,
    criteriatype BIGINT,
    module VARCHAR(1333),
    moduleinstance BIGINT,
    courseinstance BIGINT,
    timeend BIGINT,
    gradepass DECIMAL(10,5),
    role BIGINT
);
INSERT INTO mdl_course_completion_criteria (id,course,criteriatype,module,moduleinstance,courseinstance,timeend,gradepass,role) VALUES
    (1, 2, 4, 'assign', 1, NULL, NULL, NULL, NULL),
    (2, 3, 8, NULL, NULL, 2, NULL, NULL, NULL),
    (3, 3, 7, NULL, NULL, NULL, NULL, NULL, 3);

CREATE TABLE mdl_course_completion_aggr_methd (
    id BIGINT PRIMARY KEY,
    course BIGINT,
    criteriatype BIGINT,
    method SMALLINT
);

CREATE TABLE mdl_course_completions (
    id BIGINT PRIMARY KEY,
    userid BIGINT,
    course BIGINT,
    timecompleted BIGINT
);
INSERT INTO mdl_course_completions (id,userid,course,timecompleted) VALUES
    (1, 5, 2, 1795871895),
    (2, 6, 2, 1795871895),
    (3, 5, 3, NULL),
    (4, 6, 3, NULL);

CREATE TABLE mdl_course_completion_crit_compl (
    id BIGINT PRIMARY KEY,
    userid BIGINT,
    criteriaid BIGINT,
    timecompleted BIGINT
);
INSERT INTO mdl_course_completion_crit_compl (id,userid,criteriaid,timecompleted) VALUES
    (1, 5, 1, 1795871895),
    (2, 6, 1, 1795871895),
    (3, 5, 2, 1795871895),
    (4, 6, 2, 1795871895);

CREATE TABLE mdl_files (
    id BIGINT PRIMARY KEY,
    component VARCHAR(1333),
    filearea VARCHAR(1333),
    filename VARCHAR(1333)
);
INSERT INTO mdl_files (id,component,filearea,filename) VALUES
    (1, 'assignfeedback_editpdf', 'stamps', 'smile.png'),
    (2, 'assignfeedback_editpdf', 'stamps', '.'),
    (3, 'assignfeedback_editpdf', 'stamps', 'sad.png'),
    (4, 'assignfeedback_editpdf', 'stamps', 'tick.png'),
    (5, 'assignfeedback_editpdf', 'stamps', 'cross.png');
