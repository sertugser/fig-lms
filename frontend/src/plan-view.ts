import type { CurriculumCourse, StudyPlan } from './api';
import { t } from './i18n';

/** "2027-SPRING" as "2027 Spring" ("2027 Bahar" in Turkish). */
export function termName(term: string): string {
  const [year, season] = term.split('-');
  if (season === 'SPRING' || season === 'FALL') return `${year} ${t(`plan.${season}`)}`;
  return term.replace('-', ' ').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

export function loadShare(credits: number, limit: number): number {
  return limit > 0 ? Math.min(1, credits / limit) : 0;
}

/** "2027-SPRING" before "2027-FALL" before "2028-SPRING". */
export function termOrder(term: string): number {
  const [year, season] = term.split('-');
  return Number(year) * 2 + (season === 'FALL' ? 1 : 0);
}

export interface PastTerm {
  term: string;
  credits: number;
  courses: CurriculumCourse[];
}

/** The courses the student completed or is taking, by term, oldest first. */
export function pastTerms(courses: CurriculumCourse[]): PastTerm[] {
  const byTerm = new Map<string, CurriculumCourse[]>();
  for (const c of courses) {
    if (c.term) byTerm.set(c.term, [...(byTerm.get(c.term) ?? []), c]);
  }
  return [...byTerm.entries()]
    .sort(([a], [b]) => termOrder(a) - termOrder(b))
    .map(([term, list]) => ({ term, credits: list.reduce((sum, c) => sum + c.credits, 0), courses: list }));
}

/** Course code -> the term the plan puts it in. */
export function plannedTerms(plan: StudyPlan): Map<string, string> {
  return new Map(plan.terms.flatMap((term) => term.courses.map((c) => [c.code, term.term] as const)));
}

/** {@code plannedAgain}: a running course is still in the plan, because only a completed course counts as passed. */
export type RowState = { kind: 'COMPLETED' | 'IN_PROGRESS' | 'PLANNED' | 'UNPLANNED'; term?: string; plannedAgain?: string };

/** Where a course of the curriculum stands: done, running, in the plan, or left out of it. */
export function rowState(course: CurriculumCourse, planned: Map<string, string>): RowState {
  const term = planned.get(course.code);
  if (course.state === 'COMPLETED') return { kind: 'COMPLETED', term: course.term ?? undefined };
  if (course.state === 'IN_PROGRESS') return { kind: 'IN_PROGRESS', term: course.term ?? undefined, plannedAgain: term };
  return term ? { kind: 'PLANNED', term } : { kind: 'UNPLANNED' };
}
