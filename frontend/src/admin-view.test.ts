import { describe, expect, it } from 'vitest';
import type { CategoryView, Participant } from './api';
import { coursesOf, dateInput, manualStatus, participantState, startOfDay, toggled } from './admin-view';

const category = (id: number, courses: string[]): CategoryView => ({
  id,
  name: `C${id}`,
  parentId: null,
  depth: 1,
  visible: true,
  courses: courses.map((shortname) => ({ shortname, fullname: `${shortname} full`, visible: true, tags: [] })),
});

const participant = (active: boolean, enrolments: Participant['enrolments']): Participant => ({
  username: 'u',
  fullName: 'U',
  roles: ['STUDENT'],
  enrolments,
  active,
  groups: [],
});

describe('the course management helpers', () => {
  it('lists every course of the categories once, by short name', () => {
    expect(coursesOf([category(1, ['MATH101', 'CS101']), category(2, ['CS201', 'CS101'])]).map((c) => c.shortname)).toEqual([
      'CS101',
      'CS201',
      'MATH101',
    ]);
  });

  it('tells active, suspended and not current participants apart', () => {
    const manual = (status: 'ACTIVE' | 'SUSPENDED') => ({ method: 'MANUAL' as const, status, timeStart: null, timeEnd: null, active: false });
    expect(participantState(participant(true, [manual('ACTIVE')]))).toBe('active');
    expect(participantState(participant(false, [manual('SUSPENDED')]))).toBe('suspended');
    expect(participantState(participant(false, [manual('ACTIVE')]))).toBe('notCurrent');
  });

  it('finds the manual enrolment, the only one that can be suspended', () => {
    const self = { method: 'SELF' as const, status: 'ACTIVE' as const, timeStart: null, timeEnd: null, active: true };
    expect(manualStatus(participant(true, [self]))).toBeNull();
    expect(manualStatus(participant(true, [self, { ...self, method: 'MANUAL', status: 'SUSPENDED' }]))).toBe('SUSPENDED');
  });

  it('turns a date input into the start of that day and back', () => {
    const iso = startOfDay('2027-02-15');
    expect(iso).not.toBeNull();
    expect(dateInput(iso)).toBe('2027-02-15');
    expect(startOfDay('')).toBeNull();
    expect(dateInput(null)).toBe('');
  });

  it('adds an item that is missing and removes one that is there', () => {
    expect(toggled(['CS101'], 'MATH101')).toEqual(['CS101', 'MATH101']);
    expect(toggled(['CS101', 'MATH101'], 'CS101')).toEqual(['MATH101']);
  });
});
