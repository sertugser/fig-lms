import { describe, expect, it } from 'vitest';
import type { CurriculumCourse, StudyPlan } from './api';
import { loadShare, pastTerms, plannedTerms, rowState, termName, termOrder } from './plan-view';

describe('termName', () => {
  it('writes a term of the backend as a person reads it', () => {
    expect(termName('2027-SPRING')).toBe('2027 Spring');
    expect(termName('2028-FALL')).toBe('2028 Fall');
  });
});

describe('loadShare', () => {
  it('is the part of the credit limit a term uses', () => {
    expect(loadShare(15, 30)).toBe(0.5);
  });

  it('stays within the bar, also over the limit', () => {
    expect(loadShare(36, 30)).toBe(1);
  });

  it('is empty without a limit', () => {
    expect(loadShare(11, 0)).toBe(0);
  });
});

describe('the curriculum around the plan', () => {
  const course = (code: string, state: CurriculumCourse['state'], term: string | null, credits = 5): CurriculumCourse => ({
    code,
    title: code,
    credits,
    offered: 'BOTH',
    difficulty: 1,
    prerequisites: [],
    state,
    term,
    grade: null,
  });

  it('orders terms by year, spring before fall', () => {
    expect(['2027-FALL', '2026-FALL', '2027-SPRING'].sort((a, b) => termOrder(a) - termOrder(b))).toEqual([
      '2026-FALL',
      '2027-SPRING',
      '2027-FALL',
    ]);
  });

  it('groups the courses taken by term, oldest first, with their credits', () => {
    const terms = pastTerms([
      course('CS201', 'IN_PROGRESS', '2026-FALL', 6),
      course('MATH101', 'COMPLETED', '2026-SPRING'),
      course('CS101', 'COMPLETED', '2026-FALL', 6),
      course('CS301', 'NOT_TAKEN', null),
    ]);
    expect(terms.map((t) => [t.term, t.credits, t.courses.map((c) => c.code)])).toEqual([
      ['2026-SPRING', 5, ['MATH101']],
      ['2026-FALL', 12, ['CS201', 'CS101']],
    ]);
  });

  it('says where each course stands: done, running, planned or left out', () => {
    const plan = { terms: [{ term: '2027-SPRING', credits: 5, courses: [{ code: 'CS210', title: '', credits: 5 }] }] } as StudyPlan;
    const planned = plannedTerms(plan);
    expect(rowState(course('CS101', 'COMPLETED', '2026-FALL'), planned)).toEqual({ kind: 'COMPLETED', term: '2026-FALL' });
    expect(rowState(course('CS201', 'IN_PROGRESS', '2026-FALL'), planned)).toEqual({ kind: 'IN_PROGRESS', term: '2026-FALL' });
    expect(rowState(course('CS210', 'IN_PROGRESS', '2026-FALL'), planned)).toEqual({
      kind: 'IN_PROGRESS',
      term: '2026-FALL',
      plannedAgain: '2027-SPRING',
    });
    expect(rowState(course('CS210', 'NOT_TAKEN', null), planned)).toEqual({ kind: 'PLANNED', term: '2027-SPRING' });
    expect(rowState(course('CS301', 'NOT_TAKEN', null), planned)).toEqual({ kind: 'UNPLANNED' });
  });
});
