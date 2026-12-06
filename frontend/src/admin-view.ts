import type { CategoryView, Participant, Role } from './api';
import { t } from './i18n';

/** Every course the categories list, once, by short name: the choices of a prerequisite. */
export function coursesOf(categories: CategoryView[]): { shortname: string; fullname: string }[] {
  const byName = new Map<string, string>();
  for (const category of categories) for (const c of category.courses) byName.set(c.shortname, c.fullname);
  return [...byName.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([shortname, fullname]) => ({ shortname, fullname }));
}

export type ParticipantState = 'active' | 'suspended' | 'notCurrent';

/** Active when one enrolment gives access now; suspended when the manual one is suspended; otherwise not current. */
export function participantState(p: Participant): ParticipantState {
  if (p.active) return 'active';
  return p.enrolments.some((e) => e.status === 'SUSPENDED') ? 'suspended' : 'notCurrent';
}

/** Only a manual enrolment can be suspended or reactivated (Moodle's manual enrolment plugin). */
export function manualStatus(p: Participant): 'ACTIVE' | 'SUSPENDED' | null {
  return p.enrolments.find((e) => e.method === 'MANUAL')?.status ?? null;
}

/** An instant as the value of an {@code <input type="date">}, in the browser's time zone; '' when not set. */
export function dateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The start of a day picked in a date input, in the browser's time zone, as an instant; null when empty. */
export function startOfDay(value: string): string | null {
  return value ? new Date(`${value}T00:00:00`).toISOString() : null;
}

/** The list with the item added, or removed when it was there. */
export function toggled<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/** A role as the course names it (REQ-CRS-15), else its standard name. */
export function roleLabel(role: Role, names: Partial<Record<Role, string>> | undefined): string {
  return names?.[role] || t(`role.${role}`);
}
