package com.figlms.planning.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

/**
 * A teaching term (REQ-PLN-02). The autumn term (FALL) runs from September to January, the spring term (SPRING) from
 * February to June; July and August belong to no term, so the next term after them is the autumn term.
 */
record Term(int year, Season season) implements Comparable<Term> {

    enum Season { SPRING, FALL }

    /** The first term that starts after {@code now}: the plan never puts a course in a term that is already running. */
    static Term firstAfter(Instant now) {
        LocalDate date = now.atZone(ZoneOffset.UTC).toLocalDate();
        int month = date.getMonthValue();
        if (month >= 9) {
            return new Term(date.getYear() + 1, Season.SPRING); // autumn term running
        }
        if (month == 1) {
            return new Term(date.getYear(), Season.SPRING); // autumn term still running
        }
        return new Term(date.getYear(), Season.FALL); // spring term running, or the summer break
    }

    /** The term a course that starts at {@code start} belongs to; a start in July or August counts as autumn. */
    static Term containing(Instant start) {
        LocalDate date = start.atZone(ZoneOffset.UTC).toLocalDate();
        int month = date.getMonthValue();
        if (month == 1) {
            return new Term(date.getYear() - 1, Season.FALL);
        }
        return new Term(date.getYear(), month >= 7 ? Season.FALL : Season.SPRING);
    }

    Term next() {
        return season == Season.SPRING ? new Term(year, Season.FALL) : new Term(year + 1, Season.SPRING);
    }

    /** For example {@code 2027-SPRING}. */
    String label() {
        return year + "-" + season;
    }

    @Override
    public int compareTo(Term other) {
        return year != other.year ? Integer.compare(year, other.year) : season.compareTo(other.season);
    }
}
