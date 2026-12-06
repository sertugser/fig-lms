import type { Assignment, CourseFormat, Section } from './api';
import { locale, t } from './i18n';

/** A section as its heading reads: its own name, else General, the week, or "Section n" as in Moodle. */
export function sectionTitle(s: Section, format: CourseFormat): string {
  if (s.name) return s.name;
  if (s.section === 0) return t('section.general');
  if (format === 'WEEKS' && s.weekStart && s.weekEnd) {
    const day = (iso: string) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'long' });
    return `${day(s.weekStart)} – ${day(s.weekEnd)}`;
  }
  return t('section.n', { n: s.section });
}

/** Section number to its assignments, in the order given; an assignment of a section not shown is left out. */
export function bySection(assignments: Assignment[], sections: Section[]): Map<number, Assignment[]> {
  const result = new Map<number, Assignment[]>(sections.map((s) => [s.section, []]));
  for (const a of assignments) result.get(a.section)?.push(a);
  return result;
}
