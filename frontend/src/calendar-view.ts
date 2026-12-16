import type { ActivitySummary, Assignment, CalendarEntry } from './api';
import { isSet } from './format';

/** Assignment dates, quiz dates, and the user, course and site events of the calendar module (REQ-CAL-01..03). */
export type EventKind = 'due' | 'cutoff' | 'quizOpen' | 'quizClose' | 'USER' | 'COURSE' | 'SITE';

export interface CalendarEvent {
  /** Unique in the calendar, for React keys. */
  key: string;
  name: string;
  /** The course short name; null for user and site events. */
  course: string | null;
  kind: EventKind;
  at: Date;
  /** End of an event with a duration. */
  end?: Date;
  /** Where the event leads: the assignment or the quiz; calendar entries open their dialog instead. */
  link?: string;
  assignmentId?: number;
  entry?: CalendarEntry;
}

/** The groups the calendar can show or hide. */
export type EventFilter = 'activities' | 'USER' | 'COURSE' | 'SITE';

export const filterOf = (kind: EventKind): EventFilter => (kind === 'USER' || kind === 'COURSE' || kind === 'SITE' ? kind : 'activities');

export interface Month {
  year: number;
  /** 0 = January, as Date. */
  month: number;
}

/** One entry per set due date and per set cut-off date, sorted by time. */
export function eventsOf(assignments: Pick<Assignment, 'id' | 'name' | 'course' | 'dueDate' | 'cutoffDate'>[]): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const a of assignments) {
    const base = { assignmentId: a.id, name: a.name, course: a.course, link: `/assignments/${a.id}` };
    if (isSet(a.dueDate)) events.push({ ...base, key: `a${a.id}-due`, kind: 'due', at: new Date(a.dueDate) });
    if (isSet(a.cutoffDate)) events.push({ ...base, key: `a${a.id}-cutoff`, kind: 'cutoff', at: new Date(a.cutoffDate) });
  }
  return sortEvents(events);
}

/** The open and close times of quizzes (Moodle shows both in the calendar). */
export function quizEventsOf(activities: Pick<ActivitySummary, 'id' | 'name' | 'course' | 'type' | 'openAt' | 'closeAt'>[]): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const a of activities) {
    if (a.type !== 'QUIZ') continue;
    const base = { name: a.name, course: a.course, link: `/activities/${a.id}` };
    if (isSet(a.openAt)) events.push({ ...base, key: `q${a.id}-open`, kind: 'quizOpen', at: new Date(a.openAt) });
    if (isSet(a.closeAt)) events.push({ ...base, key: `q${a.id}-close`, kind: 'quizClose', at: new Date(a.closeAt) });
  }
  return sortEvents(events);
}

/** The user, course and site events. */
export function entryEventsOf(entries: CalendarEntry[]): CalendarEvent[] {
  return sortEvents(
    entries.map((e) => ({
      key: `e${e.id}`,
      name: e.name,
      course: e.course,
      kind: e.type,
      at: new Date(e.start),
      end: e.durationMinutes > 0 ? new Date(e.end) : undefined,
      entry: e,
    })),
  );
}

export function sortEvents(events: CalendarEvent[]): CalendarEvent[] {
  return [...events].sort((x, y) => x.at.getTime() - y.at.getTime() || x.key.localeCompare(y.key));
}

/** The window the month grid shows, for loading the calendar events: from its first day to the day after its last. */
export function gridWindow(month: Month): { from: Date; to: Date } {
  const days = monthGrid(month);
  const last = days[days.length - 1].date;
  return { from: days[0].date, to: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1) };
}

/** A datetime-local value for a day at 09:00, the default start of a new event on that day. */
export function defaultStart(day: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}T09:00`;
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

/** Minutes between a start and an end given as datetime-local values; 0 without an end, null when the end is not after the start. */
export function minutesBetween(start: string, end: string): number | null {
  if (!end) return 0;
  const minutes = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
  return minutes > 0 ? minutes : null;
}

export function byDay(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const days = new Map<string, CalendarEvent[]>();
  for (const e of events) days.set(dayKey(e.at), [...(days.get(dayKey(e.at)) ?? []), e]);
  return days;
}
