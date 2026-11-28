package com.figlms.advising.api;

import java.util.OptionalInt;

/**
 * Course credits and the term credit limit (REQ-ADV-11, new: Moodle has no credits). Enrolment uses it to refuse a
 * course that would take a student over the limit; the study planner uses the same limit for each planned term.
 */
public interface CreditPolicy {

    /** The most credits a student may be enrolled in during one term ({@code fig.advising.term-credit-limit}). */
    int termCreditLimit();

    /** Credits of the course, or empty when the course has none set (it then counts as 0). */
    OptionalInt creditsOf(long courseId);
}
