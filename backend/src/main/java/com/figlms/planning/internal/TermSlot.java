package com.figlms.planning.internal;

/** A term of the plan, as a value the solver can give a course. {@code index} 0 is the first planned term. */
public class TermSlot {

    private final int index;
    private final Term term;

    TermSlot(int index, Term term) {
        this.index = index;
        this.term = term;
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
