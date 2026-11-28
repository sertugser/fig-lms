package com.figlms.planning.internal;

import java.util.Set;

/**
 * A course of the curriculum ({@code pln_course}).
 *
 * @param offered       {@code FALL}, {@code SPRING} or {@code BOTH}
 * @param difficulty    1 light, 2 normal, 3 hard
 * @param courseId      the course module's id when the course exists there, else {@code null}
 * @param prerequisites codes of the courses that must be completed first
 */
record CurriculumCourse(String code, String title, int credits, String offered, int difficulty, Long courseId,
        Set<String> prerequisites) {

    boolean offeredIn(Term.Season season) {
        return "BOTH".equals(offered) || season.name().equals(offered);
    }

    boolean hard() {
        return difficulty == 3;
    }
}
