import { describe, expect, it } from 'vitest';
import type { Assignment } from './api';
import { bodyOf, daysFrom, formOf, newForm } from './assignment-form';

const assignment: Assignment = {
  id: 7,
  course: 'CS101',
  name: 'Lab 1',
  intro: null,
  allowSubmissionsFrom: '2026-10-01T08:00:00Z',
  dueDate: '2026-10-08T21:00:00Z',
  cutoffDate: '1970-01-01T00:00:00Z',
  submissionDrafts: true,
  requireStatement: false,
  maxGrade: 50,
  gradePass: 25,
  reopenMethod: 'MANUAL',
  maxAttempts: 3,
  onlineTextEnabled: true,
  fileEnabled: false,
  maxFiles: 1,
  maxUploadBytes: 1048576,
  acceptedTypes: [],
  available: true,
  availabilityInfo: '',
  section: 2,
};

describe('the assignment form', () => {
  it('starts with Moodle’s defaults: from today, due in a week, no cut-off', () => {
    const f = newForm(new Date(2026, 10, 3, 15, 30));
    expect(f.from).toBe('2026-11-03T00:00');
    expect(f.due).toBe('2026-11-10T00:00');
    expect(f.cutoffOn).toBe(false);
  });

  it('counts calendar days, not 24-hour steps', () => {
    expect(daysFrom(new Date(2026, 2, 27, 12), 3).getDate()).toBe(30);
  });

  it('fills in an existing assignment, with a date that is off kept off', () => {
    const f = formOf(assignment);
    expect([f.name, f.fromOn, f.dueOn, f.cutoffOn]).toEqual(['Lab 1', true, true, false]);
    expect([f.maxGrade, f.gradePass, f.reopen, f.maxAttempts, f.maxBytes]).toEqual([50, '25', 'MANUAL', 3, 1048576]);
  });

  it('sends what it read back unchanged, and a date that is off as 1970-01-01', () => {
    const body = bodyOf(formOf(assignment));
    expect(body.allowSubmissionsFrom).toBe('2026-10-01T08:00:00.000Z');
    expect(body.dueDate).toBe('2026-10-08T21:00:00.000Z');
    expect(body.cutoffDate).toBe('1970-01-01T00:00:00.000Z');
    expect(body.gradePass).toBe(25);
    expect(body.section).toBe(2);
    expect(bodyOf({ ...formOf(assignment), gradePass: '' }).gradePass).toBe(0);
  });
});
