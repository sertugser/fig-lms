import type { CompletionStatus, CriterionInput, CriterionType } from './api';
import { dateTime } from './format';
import { getLang, t } from './i18n';

export const CRITERION_TYPES: CriterionType[] = ['SELF', 'DATE', 'ACTIVITY', 'GRADE', 'ROLE', 'COURSE'];

/** The types whose criteria are combined with each other first (ALL or ANY), as in Moodle's completion form. */
export const GROUPED_TYPES: CriterionType[] = ['ACTIVITY', 'COURSE', 'ROLE'];

/** A new criterion of a type, with the first sensible choice filled in. */
export function blankCriterion(type: CriterionType, firstActivity: string | null, firstCourse: string | null): CriterionInput {
  switch (type) {
    case 'ACTIVITY':
      return { type, activityKey: firstActivity };
    case 'COURSE':
      return { type, otherCourse: firstCourse };
    case 'ROLE':
      return { type, role: 'EDITING_TEACHER' };
    case 'GRADE':
      return { type, gradePass: 50 };
    case 'DATE':
      return { type, timeEnd: null };
    default:
      return { type };
  }
}

/** What PUT completion-criteria takes: only the field each type uses, and SELF at most once. */
export function cleanCriteria(criteria: CriterionInput[]): CriterionInput[] {
  const result: CriterionInput[] = [];
  for (const c of criteria) {
    if (c.type === 'SELF' && result.some((r) => r.type === 'SELF')) continue;
    result.push(onlyItsField(c));
  }
  return result;
}

function onlyItsField(c: CriterionInput): CriterionInput {
  switch (c.type) {
    case 'ACTIVITY':
      return { type: c.type, activityKey: c.activityKey ?? null };
    case 'COURSE':
      return { type: c.type, otherCourse: c.otherCourse ?? null };
    case 'ROLE':
      return { type: c.type, role: c.role ?? null };
    case 'GRADE':
      return { type: c.type, gradePass: c.gradePass ?? null };
    case 'DATE':
      return { type: c.type, timeEnd: c.timeEnd ?? null };
    default:
      return { type: c.type };
  }
}

const ROLE_OF: Record<string, string> = { editingteacher: 'EDITING_TEACHER', teacher: 'TEACHER', manager: 'MANAGER', student: 'STUDENT' };

/**
 * One criterion of a status as the user reads it. The backend describes it in English ("Activity completion: Lab 1");
 * in English that text is shown, in another language the UI words it from the type and the value in the text.
 */
export function criterionText(c: CompletionStatus['criteria'][number]): string {
  if (getLang() === 'en') return c.description;
  const value = c.description.includes(': ') ? c.description.slice(c.description.indexOf(': ') + 2) : '';
  switch (c.type) {
    case 'ACTIVITY':
      return `${t('criterion.ACTIVITY')}: ${value}`;
    case 'DATE':
      return `${t('criterion.DATE')}: ${dateTime(value)}`;
    case 'GRADE':
      return `${t('criterion.GRADE')} ≥ ${c.description.replace('Course grade at least ', '')}`;
    case 'ROLE': {
      const role = ROLE_OF[c.description.replace('Marked complete by ', '')];
      return role ? `${t('criterion.ROLE')}: ${t(`role.${role}` as 'role.TEACHER')}` : t('criterion.ROLE');
    }
    default:
      return t(`criterion.${c.type}`);
  }
}
