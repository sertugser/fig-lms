-- Planning module (new): the curriculum the study planner works on (REQ-PLN-01..10) and each student's preferences.
-- Moodle has no curriculum. Courses that exist in the course module are linked by course_id, so the planner can ask
-- the advising module whether the student completed them; the others exist only in the curriculum.

CREATE TABLE pln_course (
    code       VARCHAR(20)  PRIMARY KEY,
    title      VARCHAR(255) NOT NULL,
    credits    INTEGER      NOT NULL,
    -- The terms in which the course is taught.
    offered    VARCHAR(10)  NOT NULL,
    -- 1 = light, 2 = normal, 3 = hard (REQ-PLN-07).
    difficulty INTEGER      NOT NULL,
    course_id  BIGINT,
    CONSTRAINT pln_course_credits CHECK (credits > 0 AND credits <= 60),
    CONSTRAINT pln_course_offered CHECK (offered IN ('FALL', 'SPRING', 'BOTH')),
    CONSTRAINT pln_course_difficulty CHECK (difficulty BETWEEN 1 AND 3),
    CONSTRAINT pln_course_course_once UNIQUE (course_id)
);

CREATE TABLE pln_prerequisite (
    code              VARCHAR(20) NOT NULL REFERENCES pln_course (code),
    prerequisite_code VARCHAR(20) NOT NULL REFERENCES pln_course (code),
    PRIMARY KEY (code, prerequisite_code),
    CONSTRAINT pln_prerequisite_not_self CHECK (code <> prerequisite_code)
);

-- Soft preferences of a student (REQ-PLN-06). NULL = no preference.
CREATE TABLE pln_preference (
    user_id              BIGINT PRIMARY KEY,
    max_credits_per_term INTEGER,
    CONSTRAINT pln_preference_max_credits CHECK (max_credits_per_term IS NULL OR max_credits_per_term > 0)
);

-- Sample curriculum: 10 courses, 54 credits. The three sample courses keep their prerequisite (CS201 needs CS101,
-- the same as adv_course_prerequisite). The longest chain CS101 -> CS201 -> CS202 -> CS301 takes four terms.
INSERT INTO pln_course (code, title, credits, offered, difficulty, course_id)
SELECT v.code, v.title, v.credits, v.offered, v.difficulty, c.id
FROM (VALUES ('CS101', 'Introduction to Programming', 6, 'BOTH', 1),
             ('MATH101', 'Discrete Mathematics', 5, 'BOTH', 1),
             ('CS201', 'Data Structures', 6, 'BOTH', 2),
             ('MATH201', 'Linear Algebra', 5, 'BOTH', 2),
             ('CS210', 'Databases', 5, 'SPRING', 2),
             ('CS220', 'Computer Architecture', 5, 'FALL', 2),
             ('CS202', 'Algorithms', 6, 'SPRING', 3),
             ('CS310', 'Software Engineering', 5, 'FALL', 2),
             ('CS320', 'Computer Networks', 5, 'SPRING', 2),
             ('CS301', 'Operating Systems', 6, 'FALL', 3)) AS v (code, title, credits, offered, difficulty)
LEFT JOIN crs_course c ON c.shortname = v.code;

INSERT INTO pln_prerequisite (code, prerequisite_code)
VALUES ('CS201', 'CS101'), ('MATH201', 'MATH101'), ('CS210', 'CS101'), ('CS220', 'CS101'), ('CS202', 'CS201'),
       ('CS202', 'MATH101'), ('CS310', 'CS201'), ('CS310', 'CS210'), ('CS320', 'CS220'), ('CS301', 'CS202'),
       ('CS301', 'CS220');
