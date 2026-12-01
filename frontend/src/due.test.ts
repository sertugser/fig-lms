import { describe, expect, it } from 'vitest';
import { dueState, groupByDue } from './due';

const now = new Date('2026-12-01T12:00:00Z');
const item = (name: string, dueDate: string | null, cutoffDate: string | null = null, available = true) => ({
  name,
  dueDate,
  cutoffDate,
  available,
});

describe('dueState', () => {
  it('is upcoming until the due date', () => {
    expect(dueState(item('a', '2026-12-05T00:00:00Z'), now)).toBe('upcoming');
  });

  it('is past due after the due date while there is no cut-off or it is still ahead', () => {
    expect(dueState(item('a', '2026-11-20T00:00:00Z'), now)).toBe('past');
    expect(dueState(item('a', '2026-11-20T00:00:00Z', '2026-12-10T00:00:00Z'), now)).toBe('past');
  });

  it('is closed once the cut-off date has passed, with or without a due date', () => {
    expect(dueState(item('a', '2026-11-15T00:00:00Z', '2026-11-22T00:00:00Z'), now)).toBe('closed');
    expect(dueState(item('a', null, '2026-11-22T00:00:00Z'), now)).toBe('closed');
  });

  it('is undated without a due date, also when the date is the epoch', () => {
    expect(dueState(item('a', null), now)).toBe('undated');
    expect(dueState(item('a', '1970-01-01T00:00:00Z', '1970-01-01T00:00:00Z'), now)).toBe('undated');
  });
});

describe('groupByDue', () => {
  const list = [
    item('old', '2026-10-01T00:00:00Z', '2026-10-08T00:00:00Z'),
    item('later', '2026-12-20T00:00:00Z'),
    item('free', null),
    item('soon', '2026-12-03T00:00:00Z'),
    item('recent', '2026-11-25T00:00:00Z'),
  ];

  it('puts the one due soonest forward and keeps every assignment in exactly one place', () => {
    const groups = groupByDue(list, now);

    expect(groups.next?.name).toBe('soon');
    expect(groups.upcoming.map((a) => a.name)).toEqual(['later']);
    expect(groups.undated.map((a) => a.name)).toEqual(['free']);
    expect(groups.past.map((a) => a.name)).toEqual(['recent', 'old']);
  });

  it('does not put forward an assignment the student cannot open yet', () => {
    const groups = groupByDue(
      [item('hidden', '2026-12-02T00:00:00Z', null, false), item('open', '2026-12-09T00:00:00Z')],
      now,
    );

    expect(groups.next?.name).toBe('open');
    expect(groups.upcoming.map((a) => a.name)).toEqual(['hidden']);
  });

  it('has nothing to put forward when nothing is coming', () => {
    expect(groupByDue([item('old', '2026-10-01T00:00:00Z')], now).next).toBeNull();
    expect(groupByDue([], now)).toEqual({ next: null, upcoming: [], undated: [], past: [] });
  });
});
