import type { Assignment } from './api';
import { isSet } from './format';

export type DueState = 'upcoming' | 'past' | 'closed' | 'undated';

type Dated = Pick<Assignment, 'dueDate' | 'cutoffDate' | 'available'>;

export function dueState(a: Pick<Dated, 'dueDate' | 'cutoffDate'>, now: Date): DueState {
  const at = now.getTime();
  if (isSet(a.cutoffDate) && new Date(a.cutoffDate).getTime() < at) return 'closed';
  if (!isSet(a.dueDate)) return 'undated';
  return new Date(a.dueDate).getTime() >= at ? 'upcoming' : 'past';
}

export interface DueGroups<T> {
  next: T | null;
  upcoming: T[];
  undated: T[];
  past: T[];
}

const time = (a: Pick<Dated, 'dueDate' | 'cutoffDate'>) => new Date(a.dueDate ?? a.cutoffDate ?? 0).getTime();

export function groupByDue<T extends Dated>(assignments: T[], now: Date): DueGroups<T> {
  const inState = (...states: DueState[]) => assignments.filter((a) => states.includes(dueState(a, now)));
  const coming = inState('upcoming').sort((a, b) => time(a) - time(b));
  const next = coming.find((a) => a.available) ?? null;
  return {
    next,
    upcoming: coming.filter((a) => a !== next),
    undated: inState('undated'),
    past: inState('past', 'closed').sort((a, b) => time(b) - time(a)),
  };
}
