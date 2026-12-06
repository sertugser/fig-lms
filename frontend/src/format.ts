// Formatting shared by the pages. Times are shown in the browser's time zone, in the interface language.

import { locale, t } from './i18n';
import { plural } from './plural';

/** "No date" in the new system is null or the Unix epoch (Moodle's 0). */
export function isSet(iso: string | null | undefined): iso is string {
  return !!iso && new Date(iso).getTime() > 0;
}

export function dateTime(iso: string | null | undefined): string {
  if (!isSet(iso)) {
    return '–';
  }
  return new Date(iso).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' });
}

/** Moodle's "Time remaining" wording: "2 days 3 hours", or "Assignment is overdue by: ..." when negative. */
export function timeRemaining(seconds: number | null): string {
  if (seconds === null) {
    return t('format.noDue');
  }
  const text = duration(Math.abs(seconds));
  return seconds < 0 ? t('format.overdueBy', { time: text }) : text;
}

export function duration(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts: string[] = [];
  if (days) parts.push(plural(days, 'day'));
  if (hours) parts.push(plural(hours, 'hour'));
  if (!days && minutes) parts.push(plural(minutes, 'min'));
  return parts.length ? parts.join(' ') : t('format.lessThanMinute');
}

export function bytes(n: number): string {
  if (n >= 1024 * 1024) return `${+(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${+(n / 1024).toFixed(1)} KB`;
  return t('format.bytes', { n });
}

/** Moodle's status labels for a submission. */
export function statusLabel(status: string): string {
  switch (status) {
    case 'NEW':
    case 'DRAFT':
    case 'SUBMITTED':
    case 'REOPENED':
      return t(`status.${status}`);
    default:
      return status;
  }
}

export function grade(value: number | null | undefined, max?: number): string {
  if (value === null || value === undefined) {
    return '–';
  }
  const shown = +value.toFixed(2);
  return max === undefined ? `${shown}` : `${shown} / ${+max.toFixed(2)}`;
}

/** A datetime-local input value (local time, minutes) for an ISO time, or '' for no date. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!isSet(iso)) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The ISO time for a datetime-local value, or the epoch ("no date") for ''. */
export function fromLocalInput(value: string): string {
  return value ? new Date(value).toISOString() : new Date(0).toISOString();
}
