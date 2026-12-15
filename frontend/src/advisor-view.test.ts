import { describe, expect, it } from 'vitest';
import type { AdvisorAssignee } from './api';
import { advisorCandidates, advisorLoad, canHaveAdvisor, filterAssignees } from './advisor-view';

const person = (username: string, firstname: string, lastname: string) => ({ username, firstname, lastname });
const user = (username: string, firstname: string, lastname: string, extra: Partial<AdvisorAssignee> = {}): AdvisorAssignee => ({
  ...person(username, firstname, lastname),
  suspended: false,
  advisor: null,
  assignedAt: null,
  assignedBy: null,
  adviseeCount: 0,
  ...extra,
});

const teacher1 = user('teacher1', 'Ayşe', 'Yılmaz', { adviseeCount: 2 });
const teacher2 = user('teacher2', 'Mehmet', 'Kaya');
const student1 = user('student1', 'Ali', 'Demir', { advisor: person('teacher1', 'Ayşe', 'Yılmaz') });
const student2 = user('student2', 'Zeynep', 'Çelik', { advisor: person('teacher1', 'Ayşe', 'Yılmaz') });
const student3 = user('student3', 'Can', 'Şahin');
const gone = user('teacher9', 'Old', 'Teacher', { suspended: true });
const all = [teacher1, teacher2, student1, student2, student3, gone];

describe('filterAssignees', () => {
  it('lists everyone, users without an advisor, or the students of one advisor', () => {
    expect(filterAssignees(all, { kind: 'all' }, '')).toHaveLength(6);
    expect(filterAssignees(all, { kind: 'none' }, '').map((u) => u.username)).toEqual(['teacher2', 'student3', 'teacher9']);
    expect(filterAssignees(all, { kind: 'advisor', username: 'teacher1' }, '').map((u) => u.username)).toEqual(['student1', 'student2']);
  });

  it('searches the username and the name, ignoring case and Turkish letters', () => {
    expect(filterAssignees(all, { kind: 'all' }, 'celik').map((u) => u.username)).toEqual(['student2']);
    expect(filterAssignees(all, { kind: 'all' }, 'SAHIN').map((u) => u.username)).toEqual(['student3']);
    expect(filterAssignees(all, { kind: 'all' }, 'yilmaz').map((u) => u.username)).toEqual(['teacher1']);
    expect(filterAssignees(all, { kind: 'all' }, ' student1 ').map((u) => u.username)).toEqual(['student1']);
  });
});

describe('advisorCandidates', () => {
  it('offers active users without an advisor, current advisors first, never a chosen student', () => {
    expect(advisorCandidates(all, ['student3']).map((u) => u.username)).toEqual(['teacher1', 'teacher2']);
    expect(advisorCandidates(all, ['teacher2']).map((u) => u.username)).toEqual(['teacher1', 'student3']);
  });
});

describe('canHaveAdvisor and advisorLoad', () => {
  it('keeps advisors out of the students and counts their students', () => {
    expect(canHaveAdvisor(teacher1)).toBe(false);
    expect(canHaveAdvisor(student3)).toBe(true);
    expect(advisorLoad(all)).toEqual([{ advisor: teacher1, count: 2 }]);
  });
});
