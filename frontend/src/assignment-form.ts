import type { Assignment, ReopenMethod } from './api';
import { fromLocalInput, isSet, toLocalInput } from './format';

/** The fields of the assignment form (Moodle's settings form, the parts the UI offers). */
export interface AssignmentFormState {
  name: string;
  intro: string;
  fromOn: boolean;
  from: string;
  dueOn: boolean;
  due: string;
  cutoffOn: boolean;
  cutoff: string;
  onlineText: boolean;
  files: boolean;
  maxFiles: number;
  maxBytes: number;
  drafts: boolean;
  statement: boolean;
  maxGrade: number;
  gradePass: string;
  reopen: ReopenMethod;
  maxAttempts: number;
  section: number;
}

/** Midnight {@code days} calendar days from {@code today} (not days × 24 h, which is off by an hour across a DST change). */
export function daysFrom(today: Date, days: number): Date {
  const d = new Date(today);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

/** Moodle's defaults for a new assignment: submissions from today, due in 7 days, no cut-off date. */
export function newForm(today: Date = new Date()): AssignmentFormState {
  return {
    name: '',
    intro: '',
    fromOn: true,
    from: toLocalInput(daysFrom(today, 0).toISOString()),
    dueOn: true,
    due: toLocalInput(daysFrom(today, 7).toISOString()),
    cutoffOn: false,
    cutoff: toLocalInput(daysFrom(today, 8).toISOString()),
    onlineText: false,
    files: true,
    maxFiles: 20,
    maxBytes: 0,
    drafts: false,
    statement: false,
    maxGrade: 100,
    gradePass: '',
    reopen: 'UNTIL_PASS',
    maxAttempts: 1,
    section: 0,
  };
}

/** An existing assignment in the form; a date that is not set keeps the default of a new form, switched off. */
export function formOf(a: Assignment, today: Date = new Date()): AssignmentFormState {
  const blank = newForm(today);
  const date = (iso: string | null, fallback: string) => (isSet(iso) ? toLocalInput(iso) : fallback);
  return {
    name: a.name,
    intro: a.intro ?? '',
    fromOn: isSet(a.allowSubmissionsFrom),
    from: date(a.allowSubmissionsFrom, blank.from),
    dueOn: isSet(a.dueDate),
    due: date(a.dueDate, blank.due),
    cutoffOn: isSet(a.cutoffDate),
    cutoff: date(a.cutoffDate, blank.cutoff),
    onlineText: a.onlineTextEnabled,
    files: a.fileEnabled,
    maxFiles: a.maxFiles,
    maxBytes: a.maxUploadBytes,
    drafts: a.submissionDrafts,
    statement: a.requireStatement,
    maxGrade: a.maxGrade,
    gradePass: a.gradePass === null ? '' : String(a.gradePass),
    reopen: a.reopenMethod,
    maxAttempts: a.maxAttempts,
    section: a.section,
  };
}

/** What POST and PUT take. A date that is switched off is sent as 1970-01-01, which turns it off in the backend. */
export function bodyOf(f: AssignmentFormState) {
  return {
    name: f.name,
    intro: f.intro,
    allowSubmissionsFrom: fromLocalInput(f.fromOn ? f.from : ''),
    dueDate: fromLocalInput(f.dueOn ? f.due : ''),
    cutoffDate: fromLocalInput(f.cutoffOn ? f.cutoff : ''),
    onlineTextEnabled: f.onlineText,
    fileEnabled: f.files,
    maxFiles: f.maxFiles,
    maxBytes: f.maxBytes,
    submissionDrafts: f.drafts,
    requireStatement: f.statement,
    maxGrade: f.maxGrade,
    gradePass: f.gradePass === '' ? 0 : Number(f.gradePass),
    reopenMethod: f.reopen,
    maxAttempts: f.maxAttempts,
    section: f.section,
  };
}
