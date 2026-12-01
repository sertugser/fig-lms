import { describe, expect, it } from 'vitest';
import { COURSE_COLORS, courseColor, courseTime, sortForToday } from './course-view';

const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
const course = (shortname: string, startdate: string, enddate: string | null) => ({
  shortname,
  fullname: shortname,
  visible: true,
  showGrades: true,
  startdate,
  enddate,
});

describe('courseTime', () => {
  const start = '2026-09-28T00:00:00Z';
  const end = '2027-01-18T00:00:00Z';

  it('tells the week, the number of weeks and the share of the term that has passed', () => {
    const t = courseTime(start, end, day('2026-11-30'));

    expect(t).toMatchObject({ phase: 'running', week: 10, weeks: 16, percent: 57, daysLeft: 49 });
  });

  it('is in week 1 on the first day', () => {
    expect(courseTime(start, end, day('2026-09-28'))).toMatchObject({ phase: 'running', week: 1 });
  });

  it('counts the days until a course starts', () => {
    expect(courseTime(start, end, day('2026-09-25'))).toMatchObject({ phase: 'upcoming', daysUntilStart: 3 });
  });

  it('knows that a course has ended', () => {
    expect(courseTime(start, end, day('2027-02-01'))).toMatchObject({ phase: 'ended', percent: 100 });
  });

  it('gives a week but no total or share without an end date', () => {
    expect(courseTime(start, null, day('2026-11-30'))).toMatchObject({
      phase: 'running', week: 10, weeks: null, percent: null, daysLeft: null,
    });
  });

  it('treats the epoch as no date, as the rest of the interface does', () => {
    expect(courseTime('1970-01-01T00:00:00Z', null, day('2026-11-30')).phase).toBe('undated');
    expect(courseTime(start, '1970-01-01T00:00:00Z', day('2026-11-30'))).toMatchObject({ weeks: null });
  });
});

describe('sortForToday', () => {
  it('lists running courses first (ending soonest first), then upcoming, undated and ended ones', () => {
    const courses = [
      course('OLD', '2025-09-01T00:00:00Z', '2026-01-01T00:00:00Z'),
      course('NEXT', '2027-02-01T00:00:00Z', '2027-06-01T00:00:00Z'),
      course('LONG', '2026-09-01T00:00:00Z', '2027-06-01T00:00:00Z'),
      course('NONE', '1970-01-01T00:00:00Z', null),
      course('SOON', '2026-09-01T00:00:00Z', '2027-01-01T00:00:00Z'),
    ];

    expect(sortForToday(courses, day('2026-11-30')).map((c) => c.shortname))
      .toEqual(['SOON', 'LONG', 'NEXT', 'NONE', 'OLD']);
  });

  it('does not change the list it is given', () => {
    const courses = [course('B', '2027-02-01T00:00:00Z', null), course('A', '2026-09-01T00:00:00Z', null)];

    sortForToday(courses, day('2026-11-30'));

    expect(courses.map((c) => c.shortname)).toEqual(['B', 'A']);
  });
});

describe('courseColor', () => {
  it('always gives a course the same colour', () => {
    expect(courseColor('CS101')).toBe(courseColor('CS101'));
    expect(courseColor('CS101')).toBeLessThan(COURSE_COLORS);
  });

  it('keeps the sample courses and the study plan courses apart as far as the colours go', () => {
    const sample = ['CS101', 'CS201', 'MATH101'].map(courseColor);

    expect(new Set(sample).size).toBe(3);
  });
});
