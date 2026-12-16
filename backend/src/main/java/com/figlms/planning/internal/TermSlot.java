package com.figlms.planning.internal;

/**
 * A term of the plan, as a value the solver can give a course. {@code index} 0 is the first planned term. A skipped term
 * (REQ-PLN-13) keeps its place in the order but is never offered to a course.
 */
public class TermSlot {

    private final int index;
    private final Term term;
    private final boolean skipped;

    TermSlot(int index, Term term) {
        this(index, term, false);
    }

    TermSlot(int index, Term term, boolean skipped) {
        this.index = index;
        this.term = term;
        this.skipped = skipped;
    }

    boolean skipped() {
        return skipped;
    }

    public int getIndex() {
        return index;
    }

    Term term() {
        return term;
    }

    @Override
    public String toString() {
        return term.label();
    }
}
