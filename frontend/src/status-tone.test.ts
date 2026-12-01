import { describe, expect, it } from 'vitest';
import { statusTone } from './status-tone';

describe('statusTone', () => {
  it('colours a submission status without replacing its words', () => {
    expect(statusTone('SUBMITTED')).toBe('success');
    expect(statusTone('DRAFT')).toBe('warning');
    expect(statusTone('REOPENED')).toBe('primary');
    expect(statusTone('NEW')).toBe('neutral');
  });

  it('stays neutral for a status it does not know', () => {
    expect(statusTone('SOMETHING_ELSE')).toBe('neutral');
  });
});
