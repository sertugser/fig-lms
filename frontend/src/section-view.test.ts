import { describe, expect, it } from 'vitest';
import type { Assignment, Section } from './api';
import { bySection, sectionTitle } from './section-view';

const section = (n: number, extra: Partial<Section> = {}): Section => ({
  section: n,
  name: null,
  weekStart: null,
  weekEnd: null,
  summary: '',
  visible: true,
  ...extra,
});

describe('course sections', () => {
  it('are named by their own name, else as General, a numbered section or a week', () => {
    expect(sectionTitle(section(0), 'TOPICS')).toBe('General');
    expect(sectionTitle(section(2), 'TOPICS')).toBe('Section 2');
    expect(sectionTitle(section(2, { name: 'Projects' }), 'TOPICS')).toBe('Projects');
    expect(sectionTitle(section(1, { weekStart: '2027-02-01T12:00:00Z', weekEnd: '2027-02-07T12:00:00Z' }), 'WEEKS')).toBe('1 February – 7 February');
  });

  it('group the assignments by section and leave out those of a section not shown', () => {
    const a = (id: number, s: number) => ({ id, section: s }) as Assignment;
    const groups = bySection([a(1, 0), a(2, 3), a(3, 1)], [section(0), section(1)]);
    expect([...groups.entries()].map(([n, list]) => [n, list.map((x) => x.id)])).toEqual([
      [0, [1]],
      [1, [3]],
    ]);
  });
});
