import { describe, expect, it } from 'vitest';
import { assignmentSummary, type AssignmentForm } from './assignment-summary';

const form: AssignmentForm = {
  fromOn: true,
  from: '2026-12-01T00:00',
  dueOn: true,
  due: '2026-12-08T23:59',
  cutoffOn: false,
  cutoff: '2026-12-09T23:59',
  onlineText: false,
  files: true,
  maxFiles: 3,
  drafts: false,
  maxGrade: 100,
  gradePass: '',
};
const lines = (change: Partial<AssignmentForm>) =>
  Object.fromEntries(assignmentSummary({ ...form, ...change }).map((l) => [l.label, l.value]));

describe('assignmentSummary', () => {
  it('shows a date only when it is switched on', () => {
    expect(lines({})['Due']).toContain('2026');
    expect(lines({})['Cut-off']).toBe('No cut-off');
    expect(lines({ dueOn: false })['Due']).toBe('No due date');
    expect(lines({ fromOn: false })['Opens']).toBe('At once');
  });

  it('treats an emptied date field as no date', () => {
    expect(lines({ due: '' })['Due']).toBe('No due date');
  });

  it('says what can be handed in', () => {
    expect(lines({})['Hand in']).toBe('Up to 3 files');
    expect(lines({ maxFiles: 1 })['Hand in']).toBe('One file');
    expect(lines({ onlineText: true })['Hand in']).toBe('Online text and up to 3 files');
    expect(lines({ files: false, onlineText: true })['Hand in']).toBe('Online text');
    expect(lines({ files: false })['Hand in']).toBe('Nothing chosen yet');
  });

  it('says whether students have to press submit', () => {
    expect(lines({})['Submitting']).toBe('Saving hands the work in');
    expect(lines({ drafts: true })['Submitting']).toBe('Students press submit');
  });

  it('gives the grade with its pass mark', () => {
    expect(lines({})['Grade']).toBe('Out of 100');
    expect(lines({ gradePass: '50' })['Grade']).toBe('Out of 100 · pass mark 50');
  });
});
