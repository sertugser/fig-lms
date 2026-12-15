import { describe, expect, it } from 'vitest';
import { ago, badgeText, notificationKey, notificationText } from './notification-view';

const n = (type: string, params: Record<string, string | number | boolean | null>, actorName: string | null = 'Ayse Yilmaz') =>
  ({ type, params, actorName }) as never;

describe('notification texts', () => {
  it('picks the variant of the type', () => {
    expect(notificationKey(n('APPROVAL_DECIDED', { approved: true }))).toBe('notification.text.APPROVAL_APPROVED');
    expect(notificationKey(n('APPROVAL_DECIDED', { approved: false }))).toBe('notification.text.APPROVAL_REJECTED');
    expect(notificationKey(n('ADVISOR_CHANGED', { removed: true }))).toBe('notification.text.ADVISOR_REMOVED');
    expect(notificationKey(n('FORUM_POST', { newDiscussion: true }))).toBe('notification.text.FORUM_DISCUSSION');
    expect(notificationKey(n('CALENDAR_EVENT', { site: true }))).toBe('notification.text.SITE_EVENT');
    expect(notificationKey(n('ASSIGNMENT_GRADED', { grade: null }))).toBe('notification.text.GRADE_REMOVED');
    expect(notificationKey(n('ANNOUNCEMENT', {}))).toBe('notification.text.ANNOUNCEMENT');
  });

  it('fills in the values, grades without needless decimals', () => {
    expect(notificationText(n('ASSIGNMENT_GRADED', { course: 'CS101', name: 'Lab 1', grade: 88, max: 100 }))).toBe(
      'Your submission for Lab 1 (CS101) was graded: 88 / 100.',
    );
    expect(notificationText(n('ANNOUNCEMENT', { course: 'CS101', subject: 'Room change', author: 'Ayse Yilmaz' }))).toBe(
      'Ayse Yilmaz posted “Room change” in CS101.',
    );
    expect(notificationText(n('ADVISOR_CHANGED', { advisor: 'Mehmet Kaya', removed: false }, null))).toBe('Your advisor is now Mehmet Kaya.');
  });
});

describe('ago and the badge', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  it('words recent times', () => {
    expect(ago('2026-12-16T11:59:30Z', now)).toBe('just now');
    expect(ago('2026-12-16T11:55:00Z', now)).toBe('5 min ago');
    expect(ago('2026-12-16T09:00:00Z', now)).toBe('3 h ago');
    expect(ago('2026-12-14T12:00:00Z', now)).toBe('2 days ago');
  });

  it('caps the badge', () => {
    expect(badgeText(0)).toBe('');
    expect(badgeText(7)).toBe('7');
    expect(badgeText(120)).toBe('99+');
  });
});
