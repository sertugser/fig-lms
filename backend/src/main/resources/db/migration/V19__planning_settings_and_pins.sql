-- Planning module: the student's plan settings (REQ-PLN-12), terms left empty (REQ-PLN-13) and courses pinned to a term
-- (REQ-PLN-14). Every new column has a default, so plans of students who set nothing stay the same.

-- How many terms the plan covers when the request does not say; NULL = the default of 4.
ALTER TABLE pln_preference ADD COLUMN plan_terms INTEGER;
-- REQ-PLN-07 can be switched off.
ALTER TABLE pln_preference ADD COLUMN spread_hard BOOLEAN NOT NULL DEFAULT TRUE;
-- FINISH_EARLY: take courses as soon as possible (REQ-PLN-08). BALANCED: spread the credits evenly over the terms.
ALTER TABLE pln_preference ADD COLUMN goal VARCHAR(20) NOT NULL DEFAULT 'FINISH_EARLY';
ALTER TABLE pln_preference ADD CONSTRAINT pln_preference_plan_terms CHECK (plan_terms IS NULL OR plan_terms BETWEEN 1 AND 8);
ALTER TABLE pln_preference ADD CONSTRAINT pln_preference_goal CHECK (goal IN ('FINISH_EARLY', 'BALANCED'));

-- A term the student wants to keep free of courses (an internship, an exchange term): for example 2027-FALL.
CREATE TABLE pln_skipped_term (
    user_id BIGINT      NOT NULL,
    term    VARCHAR(11) NOT NULL,
    PRIMARY KEY (user_id, term)
);

-- A course the student fixed to a term; the planner arranges the other courses around it.
CREATE TABLE pln_pin (
    user_id BIGINT      NOT NULL,
    code    VARCHAR(20) NOT NULL REFERENCES pln_course (code) ON DELETE CASCADE ON UPDATE CASCADE,
    term    VARCHAR(11) NOT NULL,
    PRIMARY KEY (user_id, code)
);
