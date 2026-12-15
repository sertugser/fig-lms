import type { ActivityCompletion, ActivitySummary, ActivityType, ActivityView, DiscussionView, ForumPost, GradingMethod, QuestionType, QuizQuestion } from './api';
import { fromLocalInput, toLocalInput } from './format';
import type { MessageKey } from './i18n';

/** What Moodle's "Add an activity or resource" chooser offers: the assignment and the types of the activity module. */
export type ChooserKind = 'ASSIGNMENT' | ActivityType;

export interface ChooserEntry {
  kind: ChooserKind;
  group: 'activity' | 'resource';
}

export const CHOOSER: ChooserEntry[] = [
  { kind: 'ASSIGNMENT', group: 'activity' },
  { kind: 'QUIZ', group: 'activity' },
  { kind: 'FORUM', group: 'activity' },
  { kind: 'RESOURCE', group: 'resource' },
  { kind: 'PAGE', group: 'resource' },
  { kind: 'URL', group: 'resource' },
];

/** Where the chooser goes for a kind, keeping the section the teacher added it from. */
export function chooserTarget(course: string, kind: ChooserKind, section: number): string {
  const c = encodeURIComponent(course);
  if (kind === 'ASSIGNMENT') return `/courses/${c}/assignments/new?section=${section}`;
  return `/courses/${c}/activities/new?type=${kind}&section=${section}`;
}

export const typeLabel = (kind: ChooserKind): MessageKey => `activityType.${kind}` as MessageKey;
export const typeHelp = (kind: ChooserKind): MessageKey => `activityHelp.${kind}` as MessageKey;

/** The completion rules a type offers (the backend's ActivityType). */
export function completionOptions(type: ActivityType): ActivityCompletion[] {
  switch (type) {
    case 'QUIZ':
      return ['NONE', 'SUBMIT', 'PASS'];
    case 'FORUM':
      return ['NONE', 'POST'];
    default:
      return ['NONE', 'VIEW'];
  }
}

/** Opening these records a view for completion; the others complete by what the student does in them. */
export const completesOnView = (type: ActivityType) => type === 'PAGE' || type === 'RESOURCE' || type === 'URL';

/** Section number to its activities, in the order given; activities of a section not shown are left out. */
export function activitiesBySection(activities: ActivitySummary[], sections: number[]): Map<number, ActivitySummary[]> {
  const result = new Map<number, ActivitySummary[]>(sections.map((s) => [s, []]));
  for (const a of activities) result.get(a.section)?.push(a);
  return result;
}

// ---- the settings form

export interface ActivityFormState {
  type: ActivityType;
  name: string;
  intro: string;
  section: number;
  visible: boolean;
  completion: ActivityCompletion;
  content: string;
  url: string;
  openAt: string;
  closeAt: string;
  timeLimitMinutes: string;
  attemptsAllowed: number;
  gradeMax: string;
  gradePass: string;
  gradingMethod: GradingMethod;
}

export function newActivityForm(type: ActivityType, section: number): ActivityFormState {
  return {
    type,
    name: '',
    intro: '',
    section,
    visible: true,
    completion: 'NONE',
    content: '',
    url: 'https://',
    openAt: '',
    closeAt: '',
    timeLimitMinutes: '',
    attemptsAllowed: 1,
    gradeMax: '10',
    gradePass: '',
    gradingMethod: 'HIGHEST',
  };
}

export function activityFormOf(a: ActivityView): ActivityFormState {
  return {
    type: a.type,
    name: a.name,
    intro: a.intro,
    section: a.section,
    visible: a.visible,
    completion: a.completion,
    content: a.content ?? '',
    url: a.url ?? '',
    openAt: toLocalInput(a.openAt),
    closeAt: toLocalInput(a.closeAt),
    timeLimitMinutes: a.timeLimitMinutes ? String(a.timeLimitMinutes) : '',
    attemptsAllowed: a.attemptsAllowed ?? 1,
    gradeMax: a.gradeMax != null ? String(a.gradeMax) : '10',
    gradePass: a.gradePass != null ? String(a.gradePass) : '',
    gradingMethod: a.gradingMethod ?? 'HIGHEST',
  };
}

/** The request body: only the fields of the type, empty optional values as the backend's "none". */
export function activityBody(f: ActivityFormState): Record<string, unknown> {
  const body: Record<string, unknown> = {
    type: f.type,
    name: f.name,
    intro: f.intro,
    section: f.section,
    visible: f.visible,
    completion: f.completion,
  };
  if (f.type === 'PAGE') body.content = f.content;
  if (f.type === 'URL') body.url = f.url.trim();
  if (f.type === 'QUIZ') {
    body.openAt = fromLocalInput(f.openAt);
    body.closeAt = fromLocalInput(f.closeAt);
    body.timeLimitMinutes = f.timeLimitMinutes.trim() === '' ? 0 : Number(f.timeLimitMinutes);
    body.attemptsAllowed = f.attemptsAllowed;
    body.gradeMax = Number(f.gradeMax);
    body.gradePass = f.gradePass.trim() === '' ? 0 : Number(f.gradePass);
    body.gradingMethod = f.gradingMethod;
  }
  return body;
}

// ---- the question editor

export interface DraftChoice {
  text: string;
  correct: boolean;
}

export interface DraftQuestion {
  key: string;
  type: QuestionType;
  text: string;
  points: string;
  choices: DraftChoice[];
  /** TRUEFALSE: is the statement true? */
  answerTrue: boolean;
}

let draftKey = 0;
const nextKey = () => `q${++draftKey}`;

export function newQuestion(type: QuestionType): DraftQuestion {
  return {
    key: nextKey(),
    type,
    text: '',
    points: '1',
    choices:
      type === 'MULTICHOICE'
        ? [
            { text: '', correct: true },
            { text: '', correct: false },
            { text: '', correct: false },
          ]
        : type === 'SHORTANSWER'
          ? [{ text: '', correct: true }]
          : [],
    answerTrue: true,
  };
}

export function draftsOf(questions: QuizQuestion[]): DraftQuestion[] {
  return questions.map((q) => ({
    key: nextKey(),
    type: q.type,
    text: q.text,
    points: String(q.points),
    choices: q.type === 'TRUEFALSE' ? [] : q.choices.map((c) => ({ text: c.text, correct: !!c.correct })),
    answerTrue: q.type === 'TRUEFALSE' ? !!q.choices.find((c) => c.text === 'True')?.correct : true,
  }));
}

/** The PUT body of the questions. */
export function questionsBody(drafts: DraftQuestion[]) {
  return drafts.map((d) => ({
    type: d.type,
    text: d.text,
    points: Number(d.points),
    choices:
      d.type === 'TRUEFALSE'
        ? [{ text: d.answerTrue ? 'True' : 'False', correct: true }]
        : d.choices.filter((c) => c.text.trim() !== '').map((c) => ({ text: c.text, correct: d.type === 'SHORTANSWER' ? true : c.correct })),
  }));
}

/** What is wrong with a question before it is sent, as a message key; null when it looks right. */
export function questionProblem(d: DraftQuestion): MessageKey | null {
  if (!d.text.trim()) return 'quizEdit.problem.text';
  const points = Number(d.points);
  if (!(points > 0 && points <= 100)) return 'quizEdit.problem.points';
  const filled = d.choices.filter((c) => c.text.trim() !== '');
  if (d.type === 'MULTICHOICE') {
    if (filled.length < 2) return 'quizEdit.problem.choices';
    if (filled.filter((c) => c.correct).length !== 1) return 'quizEdit.problem.oneRight';
  }
  if (d.type === 'SHORTANSWER' && filled.length === 0) return 'quizEdit.problem.accepted';
  return null;
}

/** A true/false choice in the interface language: the backend stores "True" and "False". */
export const choiceLabelKey = (type: QuestionType, text: string): MessageKey | null =>
  type === 'TRUEFALSE' ? (text === 'True' ? 'quiz.true' : 'quiz.false') : null;

// ---- the attempt

/** "mm:ss", or "h:mm:ss" from an hour, for the countdown of a timed attempt. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** A grade with at most two decimals, as Moodle shows it ("7.5", "10"). */
export function gradeText(value: number | null | undefined): string {
  if (value == null) return '–';
  return String(Math.round(value * 100) / 100);
}

// ---- the forum

export interface PostNode {
  post: ForumPost;
  replies: PostNode[];
}

/** The posts as a tree under the first post, replies in the order they were written (Moodle's "nested" view). */
export function postTree(discussion: Pick<DiscussionView, 'posts'>): PostNode | null {
  const nodes = new Map<number, PostNode>(discussion.posts.map((p) => [p.id, { post: p, replies: [] }]));
  let root: PostNode | null = null;
  for (const p of discussion.posts) {
    const node = nodes.get(p.id)!;
    if (p.parentId == null) root = root ?? node;
    else nodes.get(p.parentId)?.replies.push(node);
  }
  return root;
}
