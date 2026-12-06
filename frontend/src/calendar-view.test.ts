import { describe, expect, it } from 'vitest';
import { byDay, dayKey, eventsOf, inMonth, monthGrid, shiftMonth } from './calendar-view';

const assignment = (id: number, dueDate: string | null, cutoffDate: string | null = null) => ({
  id,
  name: `A${id}`,
  course: 'CS101',
  dueDate,
  cutoffDate,
});

describe('the calendar', () => {
  it('lists every set due date and cut-off, sorted, and skips "no date"', () => {
    const events = eventsOf([
      assignment(1, '2026-12-20T10:00:00Z', '2026-12-22T10:00:00Z'),
      assignment(2, '1970-01-01T00:00:00Z'),
      assignment(3, '2026-12-05T10:00:00Z'),
      assignment(4, null),
    ]);
    expect(events.map((e) => `${e.assignmentId}:${e.kind}`)).toEqual(['3:due', '1:due', '1:cutoff']);
  });

  it('shows whole weeks from Monday, with the neighbour months greyed', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const grid = monthGrid({ year: 2026, month: 11 });
    expect(grid).toHaveLength(35);
    expect(dayKey(grid[0].date)).toBe('2026-11-30');
    expect(grid[0].inMonth).toBe(false);
    expect(dayKey(grid[1].date)).toBe('2026-12-01');
    expect(grid.filter((d) => d.inMonth)).toHaveLength(31);
    expect(dayKey(grid[34].date)).toBe('2027-01-03');
  });

  it('needs six weeks when a long month starts late in the week', () => {
    // August 2027 starts on a Sunday.
    expect(monthGrid({ year: 2027, month: 7 })).toHaveLength(42);
  });

  it('moves across the year boundary', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth({ year: 2027, month: 0 }, -1)).toEqual({ year: 2026, month: 11 });
  });

  it('keeps only the events of the month, grouped by day', () => {
    const events = eventsOf([
      assignment(1, '2026-12-20T10:00:00', '2026-12-20T18:00:00'),
      assignment(2, '2027-01-02T10:00:00'),
    ]);
    const december = inMonth(events, { year: 2026, month: 11 });
    expect(december).toHaveLength(2);
    expect(byDay(december).get('2026-12-20')).toHaveLength(2);
  });
});
