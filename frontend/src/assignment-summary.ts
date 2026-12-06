import { dateTime, fromLocalInput, isSet } from './format';
import { t } from './i18n';

export interface AssignmentForm {
  fromOn: boolean;
  from: string;
  dueOn: boolean;
  due: string;
  cutoffOn: boolean;
  cutoff: string;
  onlineText: boolean;
  files: boolean;
  maxFiles: number;
  drafts: boolean;
  maxGrade: number;
  gradePass: string;
}

function when(on: boolean, value: string, otherwise: string): string {
  const iso = fromLocalInput(on ? value : '');
  return isSet(iso) ? dateTime(iso) : otherwise;
}

function handedIn({ onlineText, files, maxFiles }: AssignmentForm): string {
  const upload = maxFiles === 1 ? t('summary.oneFile') : t('summary.upToFiles', { n: maxFiles });
  if (onlineText && files) return t('summary.textAnd', { upload });
  if (onlineText) return t('summary.text');
  return files ? upload.charAt(0).toUpperCase() + upload.slice(1) : t('summary.nothing');
}

export function assignmentSummary(form: AssignmentForm): { label: string; value: string }[] {
  const pass = form.gradePass === '' ? '' : t('summary.passMark', { n: form.gradePass });
  return [
    { label: t('summary.opens'), value: when(form.fromOn, form.from, t('summary.atOnce')) },
    { label: t('summary.due'), value: when(form.dueOn, form.due, t('summary.noDue')) },
    { label: t('summary.cutoff'), value: when(form.cutoffOn, form.cutoff, t('summary.noCutoff')) },
    { label: t('summary.handIn'), value: handedIn(form) },
    { label: t('summary.submitting'), value: form.drafts ? t('summary.pressSubmit') : t('summary.savingHandsIn') },
    { label: t('summary.grade'), value: t('summary.outOf', { max: form.maxGrade, pass }) },
  ];
}
