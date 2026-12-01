import { dateTime, fromLocalInput, isSet } from './format';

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
  const upload = maxFiles === 1 ? 'one file' : `up to ${maxFiles} files`;
  if (onlineText && files) return `Online text and ${upload}`;
  if (onlineText) return 'Online text';
  return files ? upload.charAt(0).toUpperCase() + upload.slice(1) : 'Nothing chosen yet';
}

export function assignmentSummary(form: AssignmentForm): { label: string; value: string }[] {
  const pass = form.gradePass === '' ? '' : ` · pass mark ${form.gradePass}`;
  return [
    { label: 'Opens', value: when(form.fromOn, form.from, 'At once') },
    { label: 'Due', value: when(form.dueOn, form.due, 'No due date') },
    { label: 'Cut-off', value: when(form.cutoffOn, form.cutoff, 'No cut-off') },
    { label: 'Hand in', value: handedIn(form) },
    { label: 'Submitting', value: form.drafts ? 'Students press submit' : 'Saving hands the work in' },
    { label: 'Grade', value: `Out of ${form.maxGrade}${pass}` },
  ];
}
