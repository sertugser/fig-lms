import type { Submission } from './api';
import { t } from './i18n';

export type Stage = 'todo' | 'draft' | 'submitted' | 'graded';

export interface Step {
  label: string;
  state: 'done' | 'current' | 'ahead';
}

function stageOf({ status, grade }: Pick<Submission, 'status' | 'grade'>): Stage {
  if (status === 'DRAFT') return 'draft';
  if (status === 'REOPENED') return 'todo';
  if (grade !== null) return 'graded';
  return status === 'SUBMITTED' ? 'submitted' : 'todo';
}

export function handIn(
  submission: Pick<Submission, 'status' | 'grade'>,
  drafts: boolean,
): { stage: Stage; steps: Step[] } {
  const stage = stageOf(submission);
  const labels = drafts ? [t('steps.addWork'), t('steps.submit'), t('steps.grade')] : [t('steps.handIn'), t('steps.grade')];
  const current = {
    todo: 0,
    draft: drafts ? 1 : 0,
    submitted: labels.length - 1,
    graded: labels.length,
  }[stage];
  const state = (i: number): Step['state'] => (i < current ? 'done' : i === current ? 'current' : 'ahead');
  return { stage, steps: labels.map((label, i) => ({ label, state: state(i) })) };
}
