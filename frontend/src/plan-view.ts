import type { CurriculumCourse, PlannedCourse, PlanTerm, PlanWhy, StudyPlan } from './api';
import { t } from './i18n';

/**
 * A term of the backend by its academic year, as a university names it: "2026-FALL" is "2026-2027 Fall" and the
 * spring after it, "2027-SPRING", is "2026-2027 Spring" ("2026-2027 Güz", "2026-2027 Bahar" in Turkish).
 */
export function termName(term: string): string {
  const [year, season] = term.split('-');
  const start = Number(year) - (season === 'SPRING' ? 1 : 0);
  if (season === 'SPRING' || season === 'FALL') return `${start}-${start + 1} ${t(`plan.${season}`)}`;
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

/** The planner's warnings (REQ-PLN-06, -07) in the interface language and with academic-year term names; others as sent. */
export function warningText(warning: string): string {
  const credits = /^(\d{4}-(?:SPRING|FALL)): (\d+) credits, more than the preferred (\d+)\.$/.exec(warning);
  if (credits) return t('plan.warn.credits', { term: termName(credits[1]), n: credits[2], max: credits[3] });
  const hard = /^(\d{4}-(?:SPRING|FALL)): (\d+) hard courses in one term\.$/.exec(warning);
  if (hard) return t('plan.warn.hard', { term: termName(hard[1]), n: hard[2] });
  return warning;
}

/** REQ-PLN-15: why a course is in its term, in one short sentence. */
export function whyText(why: PlanWhy): string {
  if (why.reason === 'PINNED') return t('plan.why.pinned');
  if (why.reason === 'LATER') return t(`plan.why.later.${why.cause ?? 'BALANCE'}`, { term: termName(why.earliest ?? '') });
  const first = why.after.length > 0 ? t('plan.why.after', { list: why.after.join(', ') }) : t('plan.why.first');
  return why.offered === 'BOTH' ? first : `${first} ${t('plan.why.only', { season: t(`plan.offered.${why.offered}`) })}`;
}

/** The terms of the plan a course can be pinned to: not skipped, and taught in that season. */
export function pinTargets(course: Pick<PlannedCourse, 'why'>, terms: PlanTerm[]): string[] {
  return terms
    .filter((term) => !term.skipped && (course.why.offered === 'BOTH' || term.term.endsWith(`-${course.why.offered}`)))
    .map((term) => term.term);
}

/** The skipped terms after turning {@code term} on or off. */
export function toggleSkipped(skipped: string[], term: string): string[] {
  return skipped.includes(term) ? skipped.filter((s) => s !== term) : [...skipped, term].sort((a, b) => termOrder(a) - termOrder(b));
}

/** Why a course is not in the plan (REQ-PLN-05) in the interface language; an unknown reason keeps the backend's text. */
export function unplannedText(course: StudyPlan['unplanned'][number]): string {
  const known = ['PREREQUISITE_NOT_PLANNED', 'NO_TERM_LEFT', 'CREDIT_LIMIT'];
  return known.includes(course.reason) ? t(`plan.unplannedReason.${course.reason}` as 'plan.unplannedReason.NO_TERM_LEFT') : course.message;
}
