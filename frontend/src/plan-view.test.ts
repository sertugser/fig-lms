import { describe, expect, it } from 'vitest';
import { loadShare, termName } from './plan-view';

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
