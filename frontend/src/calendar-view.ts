import type { Assignment } from './api';
import { isSet } from './format';

export interface CalendarEvent {
  assignmentId: number;
  name: string;
  course: string;
  kind: 'due' | 'cutoff';
  at: Date;
}

export interface Month {
  year: number;
  /** 0 = January, as Date. */
  month: number;
}

/** One entry per set due date and per set cut-off date, sorted by time. */
export function eventsOf(assignments: Pick<Assignment, 'id' | 'name' | 'course' | 'dueDate' | 'cutoffDate'>[]): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const a of assignments) {
    if (isSet(a.dueDate)) events.push({ assignmentId: a.id, name: a.name, course: a.course, kind: 'due', at: new Date(a.dueDate) });
    if (isSet(a.cutoffDate)) {
      events.push({ assignmentId: a.id, name: a.name, course: a.course, kind: 'cutoff', at: new Date(a.cutoffDate) });
    }
  }
  return events.sort((x, y) => x.at.getTime() - y.at.getTime());
}

export function monthOf(date: Date): Month {
  return { year: date.getFullYear(), month: date.getMonth() };
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const d = new Date(year, month + by, 1);
  return monthOf(d);
}

/** The local calendar day of a time, as "YYYY-MM-DD". */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The days shown for a month, weeks starting on Monday: the days of the month, with the days of the neighbour months
 * that fill the first and the last week. Always whole weeks.
 */
export function monthGrid({ year, month }: Month): { date: Date; inMonth: boolean }[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((lead + daysInMonth) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => {
    const date = new Date(year, month, 1 - lead + i);
    return { date, inMonth: date.getMonth() === month };
  });
}

export function inMonth(events: CalendarEvent[], { year, month }: Month): CalendarEvent[] {
  return events.filter((e) => e.at.getFullYear() === year && e.at.getMonth() === month);
}

export function byDay(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const days = new Map<string, CalendarEvent[]>();
  for (const e of events) days.set(dayKey(e.at), [...(days.get(dayKey(e.at)) ?? []), e]);
  return days;
}
