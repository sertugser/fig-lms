import { describe, expect, it } from 'vitest';
import { handIn } from './handin';

const steps = (status: string, grade: number | null, drafts: boolean) =>
  handIn({ status, grade }, drafts).steps.map((s) => `${s.label}:${s.state}`);

describe('handIn', () => {
  it('starts with the work to hand in', () => {
    expect(handIn({ status: 'NEW', grade: null }, false).stage).toBe('todo');
    expect(steps('NEW', null, false)).toEqual(['Hand in:current', 'Grade:ahead']);
  });

  it('has three steps when the student has to press submit', () => {
    expect(steps('NEW', null, true)).toEqual(['Add your work:current', 'Submit:ahead', 'Grade:ahead']);
    expect(handIn({ status: 'DRAFT', grade: null }, true).stage).toBe('draft');
    expect(steps('DRAFT', null, true)).toEqual(['Add your work:done', 'Submit:current', 'Grade:ahead']);
  });

  it('waits for the grade once the work is submitted', () => {
    expect(handIn({ status: 'SUBMITTED', grade: null }, true).stage).toBe('submitted');
    expect(steps('SUBMITTED', null, true)).toEqual(['Add your work:done', 'Submit:done', 'Grade:current']);
    expect(steps('SUBMITTED', null, false)).toEqual(['Hand in:done', 'Grade:current']);
  });

  it('is complete when a grade is there', () => {
    expect(handIn({ status: 'SUBMITTED', grade: 0 }, false).stage).toBe('graded');
    expect(steps('SUBMITTED', 85, false)).toEqual(['Hand in:done', 'Grade:done']);
    expect(handIn({ status: 'NEW', grade: 40 }, false).stage).toBe('graded');
  });

  it('asks for work again when the assignment is reopened', () => {
    expect(handIn({ status: 'REOPENED', grade: null }, false).stage).toBe('todo');
  });

  it('treats a graded attempt that went back to draft as a draft', () => {
    expect(handIn({ status: 'DRAFT', grade: 40 }, true).stage).toBe('draft');
    expect(steps('DRAFT', null, false)).toEqual(['Hand in:current', 'Grade:ahead']);
  });
});
