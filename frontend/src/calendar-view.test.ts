import { describe, expect, it } from 'vitest';
import { byDay, dayKey, defaultStart, entryEventsOf, eventsOf, filterOf, gridWindow, inMonth, minutesBetween, monthGrid, quizEventsOf, shiftMonth } from './calendar-view';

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

describe('calendar events beyond assignments', () => {
  const entry = (id: number, type: 'USER' | 'COURSE' | 'SITE', start: string, durationMinutes = 0) =>
    ({
      id,
      type,
      name: `E${id}`,
      description: '',
      location: '',
      course: type === 'COURSE' ? 'CS101' : null,
      courseName: null,
      start,
      end: new Date(new Date(start).getTime() + durationMinutes * 60000).toISOString(),
      durationMinutes,
      repeatId: null,
      seriesSize: 1,
      owner: null,
      ownerName: null,
      canEdit: true,
    }) as const;

  it('adds quiz open and close times, linked to the quiz', () => {
    const events = quizEventsOf([
      { id: 7, name: 'Quiz 1', course: 'CS101', type: 'QUIZ', openAt: '2026-12-01T09:00:00Z', closeAt: '2026-12-08T09:00:00Z' },
      { id: 8, name: 'Page', course: 'CS101', type: 'PAGE', openAt: '2026-12-01T09:00:00Z', closeAt: null },
      { id: 9, name: 'Quiz 2', course: 'CS101', type: 'QUIZ', openAt: null, closeAt: null },
    ]);
    expect(events.map((e) => `${e.key}:${e.kind}:${e.link}`)).toEqual(['q7-open:quizOpen:/activities/7', 'q7-close:quizClose:/activities/7']);
  });

  it('turns calendar entries into events with their end, sorted', () => {
    const events = entryEventsOf([entry(2, 'SITE', '2026-12-20T10:00:00Z'), entry(1, 'USER', '2026-12-10T10:00:00Z', 90)]);
    expect(events.map((e) => e.key)).toEqual(['e1', 'e2']);
    expect(events[0].end?.toISOString()).toBe('2026-12-10T11:30:00.000Z');
    expect(events[1].end).toBeUndefined();
    expect(filterOf(events[1].kind)).toBe('SITE');
    expect(filterOf('quizClose')).toBe('activities');
  });

  it('loads the whole grid and starts new events at nine', () => {
    const w = gridWindow({ year: 2026, month: 11 });
    expect(dayKey(w.from)).toBe('2026-11-30');
    expect(dayKey(w.to)).toBe('2027-01-04');
    expect(defaultStart(new Date(2026, 11, 5))).toBe('2026-12-05T09:00');
  });

  it('measures a duration from the form', () => {
    expect(minutesBetween('2026-12-05T09:00', '2026-12-05T10:30')).toBe(90);
    expect(minutesBetween('2026-12-05T09:00', '')).toBe(0);
    expect(minutesBetween('2026-12-05T09:00', '2026-12-05T08:00')).toBeNull();
  });
});
