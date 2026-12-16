import { describe, expect, it } from 'vitest';
import { clashes, pathText, quotaPercent, uploadProblem } from './private-files-view';

const listing = { usedBytes: 900, quotaBytes: 1000, maxUploadBytes: 500, files: [{ filename: 'Notes.txt' }], path: [] } as never;

describe('private files view', () => {
  it('shows the quota as a percentage', () => {
    expect(quotaPercent(0, 1000)).toBe(0);
    expect(quotaPercent(999, 1000)).toBe(99);
    expect(quotaPercent(2000, 1000)).toBe(100);
    expect(quotaPercent(1, 0)).toBe(100);
  });

  it('finds uploads that do not fit', () => {
    expect(uploadProblem([{ name: 'big.zip', size: 600 }], listing)).toEqual({ kind: 'tooLarge', name: 'big.zip' });
    expect(uploadProblem([{ name: 'a', size: 60 }, { name: 'b', size: 50 }], listing)).toEqual({ kind: 'quota' });
    expect(uploadProblem([{ name: 'a', size: 100 }], listing)).toBeNull();
  });

  it('names the files that are already there, ignoring case', () => {
    expect(clashes([{ name: 'notes.txt' }, { name: 'new.txt' }], listing)).toEqual(['notes.txt']);
  });

  it('writes the folder path', () => {
    expect(pathText({ path: [{ id: 1, name: '' }] })).toBe('/');
    expect(pathText({ path: [{ id: 1, name: '' }, { id: 2, name: 'Notes' }, { id: 3, name: 'Week 1' }] })).toBe('/Notes/Week 1');
  });
});
