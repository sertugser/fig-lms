import type { CourseSummary } from './api';
import { isSet } from './format';

const DAY = 86_400_000;
const WEEK = 7 * DAY;

export const COURSE_COLORS = 8;

export function courseColor(shortname: string): number {
  let h = 0;
  for (const ch of shortname) h = (h * 59 + ch.charCodeAt(0)) % 100003;
  return h % COURSE_COLORS;
}

export type CourseTime =
  | { phase: 'undated' }
  | { phase: 'upcoming'; daysUntilStart: number }
  | {
      phase: 'running' | 'ended';
      week: number;
      weeks: number | null;
      percent: number | null;
      daysLeft: number | null;
    };

export function courseTime(startdate: string, enddate: string | null, now: Date): CourseTime {
  if (!isSet(startdate)) return { phase: 'undated' };
  const start = new Date(startdate).getTime();
  const at = now.getTime();
  if (at < start) return { phase: 'upcoming', daysUntilStart: Math.ceil((start - at) / DAY) };
  const week = Math.floor((at - start) / WEEK) + 1;
  if (!isSet(enddate) || new Date(enddate).getTime() <= start) {
    return { phase: 'running', week, weeks: null, percent: null, daysLeft: null };
  }
  const end = new Date(enddate).getTime();
  const weeks = Math.ceil((end - start) / WEEK);
  const ended = at > end;
  return {
    phase: ended ? 'ended' : 'running',
    week: Math.min(week, weeks),
    weeks,
    percent: ended ? 100 : Math.round(((at - start) / (end - start)) * 100),
    daysLeft: ended ? 0 : Math.ceil((end - at) / DAY),
  };
}

const PHASE_ORDER = { running: 0, upcoming: 1, undated: 2, ended: 3 } as const;

function nearness(t: CourseTime): number {
  if (t.phase === 'upcoming') return t.daysUntilStart;
  if (t.phase === 'running') return t.daysLeft ?? Number.MAX_SAFE_INTEGER;
  return 0;
}

export function sortForToday<T extends CourseSummary>(courses: T[], now: Date): T[] {
  const key = (c: T) => courseTime(c.startdate, c.enddate, now);
  return [...courses].sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    if (x.phase !== y.phase) return PHASE_ORDER[x.phase] - PHASE_ORDER[y.phase];
    if (x.phase === 'ended') return (b.enddate ?? '').localeCompare(a.enddate ?? '');
    return nearness(x) - nearness(y) || a.fullname.localeCompare(b.fullname);
  });
}
