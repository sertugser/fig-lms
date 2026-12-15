import { describe, expect, it } from 'vitest';
import type { CurriculumCourse, PlanWhy, StudyPlan } from './api';
import { loadShare, pastTerms, pinTargets, plannedTerms, rowState, termName, termOrder, toggleSkipped, warningText, whyText } from './plan-view';

describe('termName', () => {
  it('names a term by its academic year: autumn and the spring after it share one', () => {
    expect(termName('2026-FALL')).toBe('2026-2027 Fall');
    expect(termName('2027-SPRING')).toBe('2026-2027 Spring');
    expect(termName('2028-FALL')).toBe('2028-2029 Fall');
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

describe('warningText', () => {
  it('names the term by its academic year and keeps the numbers', () => {
    expect(warningText('2027-SPRING: 16 credits, more than the preferred 12.')).toBe('2026-2027 Spring: 16 credits, more than the preferred 12.');
    expect(warningText('2027-FALL: 2 hard courses in one term.')).toBe('2027-2028 Fall: 2 hard courses in one term.');
  });

  it('leaves a warning it does not know as the backend sent it', () => {
    expect(warningText('Something new.')).toBe('Something new.');
  });
});

describe('whyText', () => {
  const why: PlanWhy = { reason: 'EARLIEST', after: [], offered: 'BOTH', cause: null, earliest: null };

  it('names the prerequisites a course waits for and the only season it is taught in', () => {
    expect(whyText({ ...why, after: ['CS201', 'MATH101'], offered: 'SPRING' })).toBe(
      'The first term after CS201, MATH101. Taught only in Spring.',
    );
    expect(whyText(why)).toBe('The first term it can be taken.');
  });

  it('says why an earlier term was not used', () => {
    expect(whyText({ ...why, reason: 'LATER', cause: 'HARD_COURSES', earliest: '2027-SPRING' })).toBe(
      '2026-2027 Spring was possible, but already has a hard course.',
    );
    expect(whyText({ ...why, reason: 'PINNED' })).toBe('You pinned it to this term.');
  });
});

describe('pinTargets', () => {
  const terms = [
    { term: '2027-SPRING', credits: 0, skipped: false, courses: [] },
    { term: '2027-FALL', credits: 0, skipped: true, courses: [] },
    { term: '2028-SPRING', credits: 0, skipped: false, courses: [] },
    { term: '2028-FALL', credits: 0, skipped: false, courses: [] },
  ];
  const course = (offered: PlanWhy['offered']) => ({ why: { reason: 'EARLIEST', after: [], offered, cause: null, earliest: null } satisfies PlanWhy });

  it('offers only terms that are not skipped and in which the course is taught', () => {
    expect(pinTargets(course('SPRING'), terms)).toEqual(['2027-SPRING', '2028-SPRING']);
    expect(pinTargets(course('FALL'), terms)).toEqual(['2028-FALL']);
    expect(pinTargets(course('BOTH'), terms)).toEqual(['2027-SPRING', '2028-SPRING', '2028-FALL']);
  });
});

describe('toggleSkipped', () => {
  it('adds a term in order and removes it again', () => {
    expect(toggleSkipped(['2028-FALL'], '2027-FALL')).toEqual(['2027-FALL', '2028-FALL']);
    expect(toggleSkipped(['2027-FALL', '2028-FALL'], '2027-FALL')).toEqual(['2028-FALL']);
  });
});
