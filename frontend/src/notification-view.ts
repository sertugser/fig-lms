import type { AppNotification, NotificationType } from './api';
import { dateTime } from './format';
import { locale, t, type MessageKey } from './i18n';
import { gradeText } from './activity-view';

/** Every type, in the order the preferences list them. */
export const NOTIFICATION_TYPES: NotificationType[] = [
  'ASSIGNMENT_CREATED',
  'ASSIGNMENT_SUBMITTED',
  'ASSIGNMENT_GRADED',
  'GRADE_UPDATED',
  'ANNOUNCEMENT',
  'ENROLLED',
  'APPROVAL_REQUESTED',
  'APPROVAL_DECIDED',
  'ADVISOR_CHANGED',
  'ADVISEE_ADDED',
  'FORUM_POST',
  'CALENDAR_EVENT',
];

/** The message key of a notification: some types have a variant (approved or not, a new discussion, a site event). */
export function notificationKey(n: Pick<AppNotification, 'type' | 'params'>): MessageKey {
  const p = n.params;
  switch (n.type) {
    case 'APPROVAL_DECIDED':
      return p.approved ? 'notification.text.APPROVAL_APPROVED' : 'notification.text.APPROVAL_REJECTED';
    case 'ADVISOR_CHANGED':
      return p.removed ? 'notification.text.ADVISOR_REMOVED' : 'notification.text.ADVISOR_CHANGED';
    case 'FORUM_POST':
      return p.newDiscussion ? 'notification.text.FORUM_DISCUSSION' : 'notification.text.FORUM_REPLY';
    case 'CALENDAR_EVENT':
      return p.site ? 'notification.text.SITE_EVENT' : 'notification.text.COURSE_EVENT';
    case 'ASSIGNMENT_GRADED':
    case 'GRADE_UPDATED':
      return p.grade == null ? 'notification.text.GRADE_REMOVED' : (`notification.text.${n.type}` as MessageKey);
    default:
      return `notification.text.${n.type}` as MessageKey;
  }
}

/** The sentence of a notification in the interface language, filled from its values. */
export function notificationText(n: Pick<AppNotification, 'type' | 'params' | 'actorName'>): string {
  const p = n.params;
  const vars: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(p)) if (value != null && typeof value !== 'boolean') vars[key] = String(value);
  vars.actor = n.actorName ?? t('notification.someone');
  if (typeof p.grade === 'number') vars.grade = gradeText(p.grade);
  if (typeof p.max === 'number') vars.max = gradeText(p.max);
  if (typeof p.start === 'string') vars.start = dateTime(p.start);
  if (typeof p.due === 'string') vars.due = dateTime(p.due);
  if (typeof p.role === 'string') vars.role = t(`role.${p.role}` as MessageKey).toLocaleLowerCase(locale());
  vars.course = typeof p.course === 'string' ? p.course : '';
  return t(notificationKey(n), vars);
}

/** "now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function ago(iso: string, now: Date = new Date()): string {
  const seconds = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return t('notification.now');
  if (seconds < 3600) return t('notification.minutesAgo', { n: Math.floor(seconds / 60) });
  if (seconds < 86400) return t('notification.hoursAgo', { n: Math.floor(seconds / 3600) });
  if (seconds < 7 * 86400) return t('notification.daysAgo', { n: Math.floor(seconds / 86400) });
  return dateTime(iso);
}

/** The badge of the bell: nothing at 0, "99+" from 100. */
export function badgeText(unread: number): string {
  if (unread <= 0) return '';
  return unread > 99 ? '99+' : String(unread);
}
