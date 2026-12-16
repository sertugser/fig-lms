// The backend's REST API (backend/src/main/java/com/figlms/*/internal/*Controller.java). Every call goes to the same
// origin under /api: in development Vite forwards it, in Docker nginx does.

import { t } from './i18n';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly body: unknown,
  ) {
    super(message);
  }
}

/** The CSRF token the backend puts in the XSRF-TOKEN cookie; session requests that change data must send it back. */
export function csrfToken(cookie: string = document.cookie): string | null {
  for (const part of cookie.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === 'XSRF-TOKEN') {
      return decodeURIComponent(value.join('='));
    }
  }
  return null;
}

/** The new system's error body is {"error": CODE, "message": text}; anything else gets a generic code. */
export function toApiError(status: number, body: unknown): ApiError {
  if (body && typeof body === 'object' && 'error' in body) {
    const b = body as { error: unknown; message?: unknown };
    return new ApiError(status, String(b.error), String(b.message ?? b.error), body);
  }
  return new ApiError(status, `HTTP_${status}`, t('error.server', { status }), body);
}

let onUnauthenticated: (() => void) | null = null;

/** Called when a call answers 401: the session has ended (timed out, or logged out in another tab). */
export function whenUnauthenticated(handler: (() => void) | null) {
  onUnauthenticated = handler;
}

async function request<T>(method: string, path: string, body?: BodyInit | object): Promise<T> {
  // X-Requested-With: the backend then answers 401 without a Basic challenge, so the browser shows no login window.
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (method !== 'GET') {
    const token = csrfToken();
    if (token) {
      headers['X-XSRF-TOKEN'] = token;
    }
  }
  const response = await fetch(path, { method, headers, body: payload, credentials: 'same-origin' });
  const text = await response.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (!response.ok) {
    if (response.status === 401 && path !== '/api/identity/login') {
      onUnauthenticated?.();
    }
    throw toApiError(response.status, parsed);
  }
  return parsed as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  delete: <T>(path: string) => request<T>('DELETE', path),
  post: <T>(path: string, body?: BodyInit | object) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body?: object) => request<T>('PUT', path, body ?? {}),
};

// ---- shapes of the answers (only the fields the UI uses) ----

export interface Me {
  id: number;
  username: string;
  firstname: string;
  lastname: string;
  email: string | null;
  siteAdmin: boolean;
}

/** An account as the site administrator's user list shows it (GET /api/identity/users). */
export type UserAccount = Me & { suspended: boolean };

export type Role = 'STUDENT' | 'TEACHER' | 'EDITING_TEACHER' | 'MANAGER';
export type EnrolmentMethod = 'MANUAL' | 'SELF' | 'GUEST';

export interface Participant {
  username: string;
  fullName: string;
  roles: Role[];
  enrolments: { method: EnrolmentMethod; status: 'ACTIVE' | 'SUSPENDED'; timeStart: string | null; timeEnd: string | null; active: boolean }[];
  active: boolean;
  groups: string[];
}

/** The self enrolment method of a course as its settings form reads and writes it. */
export interface SelfEnrolmentSettings {
  enabled: boolean;
  enrolmentKey: string | null;
  maxEnrolled: number;
  enrolStart: string | null;
  enrolEnd: string | null;
  enrolPeriodSeconds: number | null;
  allowNew: boolean;
}

export type CriterionType = 'SELF' | 'DATE' | 'ACTIVITY' | 'GRADE' | 'ROLE' | 'COURSE';

/** One course completion criterion, as PUT completion-criteria takes it and GET completion-settings returns it. */
export interface CriterionInput {
  type: CriterionType;
  activityKey?: string | null;
  otherCourse?: string | null;
  role?: Role | null;
  gradePass?: number | null;
  timeEnd?: string | null;
}

export interface CompletionSettings {
  overall: 'ALL' | 'ANY';
  methods: Partial<Record<CriterionType, 'ALL' | 'ANY'>>;
  criteria: CriterionInput[];
  activities: { key: string; name: string }[];
}

/** A user's course completion (GET /api/advising/courses/{c}/completion/{username}). */
export interface CompletionStatus {
  tracked: boolean;
  complete: boolean;
  timeCompleted: string | null;
  overall: string;
  criteria: { id: number; type: CriterionType; description: string; met: boolean }[];
}

export interface GradeCategory {
  id: number;
  parentId: number | null;
  fullname: string;
  aggregation: string;
  aggregateOnlyGraded: boolean;
  dropLow: number;
  keepHigh: number;
}

/** A grade item with its category (GET /api/grading/courses/{c}/items). */
export interface GradeItemInfo {
  id: number;
  name: string;
  type: 'COURSE' | 'CATEGORY' | 'ACTIVITY' | 'MANUAL';
  gradeMin: number;
  gradeMax: number;
  gradePass: number | null;
  weight: number;
  hidden: boolean;
  locked: boolean;
  categoryId: number;
}

export interface EnrolmentMethodView {
  method: EnrolmentMethod;
  enabled: boolean;
  defaultRole: Role;
}

export interface CourseSummary {
  shortname: string;
  fullname: string;
  idnumber?: string | null;
  categoryId?: number;
  visible: boolean;
  showGrades: boolean;
  startdate: string;
  enddate: string | null;
}

export type CourseFormat = 'TOPICS' | 'WEEKS';
export type GroupMode = 'NONE' | 'SEPARATE' | 'VISIBLE';

/** The course settings beyond names and dates (REQ-CRS-12, REQ-CRS-15). */
export interface CourseOptions {
  summary: string;
  format: CourseFormat;
  lang: 'en' | 'tr' | null;
  newsItems: number;
  showActivityDates: boolean;
  enableCompletion: boolean;
  groupMode: GroupMode;
  roleNames: Partial<Record<Role, string>>;
  tags: string[];
}

export interface CourseDetails {
  course: CourseSummary;
  contacts: string[];
  selfEnrolmentOpen: boolean;
  options: CourseOptions;
}

/** A course section (REQ-CRS-13); {@code name} is null for the format's own name. */
export interface Section {
  section: number;
  name: string | null;
  weekStart: string | null;
  weekEnd: string | null;
  summary: string;
  visible: boolean;
}

export interface Group {
  id: number;
  name: string;
  description: string;
  members: { username: string; fullName: string }[];
}

export interface CourseAccess {
  course: string;
  access: boolean;
  capabilities: string[];
}

export interface CategoryView {
  id: number;
  name: string;
  parentId: number | null;
  depth: number;
  visible: boolean;
  courses: { shortname: string; fullname: string; visible: boolean; tags: string[] }[];
}

export type ReopenMethod = 'MANUAL' | 'AUTOMATIC' | 'UNTIL_PASS';

export interface Assignment {
  id: number;
  course: string;
  name: string;
  intro: string | null;
  allowSubmissionsFrom: string | null;
  dueDate: string | null;
  cutoffDate: string | null;
  submissionDrafts: boolean;
  requireStatement: boolean;
  maxGrade: number;
  gradePass: number | null;
  reopenMethod: ReopenMethod;
  maxAttempts: number;
  onlineTextEnabled: boolean;
  fileEnabled: boolean;
  maxFiles: number;
  maxUploadBytes: number;
  acceptedTypes: string[];
  available: boolean;
  availabilityInfo: string;
  section: number;
}

export interface FileView {
  id: number;
  filename: string;
  mimetype: string;
  size: number;
  url: string;
}

export interface Refusal {
  code: string;
  message: string;
}

export interface Submission {
  assignmentId: number;
  username: string;
  attemptNumber: number;
  status: string;
  onlineText: string | null;
  files: FileView[];
  timeModified: string | null;
  late: boolean;
  effectiveDueDate: string | null;
  cutoffDate: string | null;
  extensionDueDate: string | null;
  locked: boolean;
  timeRemaining: number | null;
  canEdit: boolean;
  editRefusal: Refusal | null;
  canSubmit: boolean;
  statement: string | null;
  grade: number | null;
  maxGrade: number;
  maxAttempts: number;
  history: { attemptNumber: number; status: string; grade: number | null }[];
}

export interface SubmissionRow {
  username: string;
  fullName: string;
  attemptNumber: number;
  status: string;
  timeModified: string | null;
  late: boolean;
  grade: number | null;
  locked: boolean;
}

export interface GradeItem {
  id: number;
  name: string;
  type: string;
  grade: number | null;
  gradeMax: number;
  gradePass: number | null;
  weight: number;
  hidden: boolean;
}

export interface UserReport {
  course: string;
  username: string;
  fullName: string;
  items: GradeItem[];
  total: number | null;
  totalHidden: boolean;
}

export interface GraderReport {
  course: string;
  items: GradeItem[];
  students: UserReport[];
}

export interface PrerequisiteCheck {
  allowed: boolean;
  reason: string;
  missingPrerequisites: string[];
}

export interface StudyPlan {
  student: string;
  firstTerm: string;
  creditLimit: number;
  valid: boolean;
  completed: string[];
  terms: { term: string; credits: number; courses: { code: string; title: string; credits: number }[] }[];
  unplanned: { code: string; title: string; credits: number; reason: string; message: string }[];
  warnings: string[];
}

export type CurriculumState = 'COMPLETED' | 'IN_PROGRESS' | 'NOT_TAKEN';

/** One course of the curriculum seen from the student (GET /api/planning/students/{u}/curriculum). */
export interface CurriculumCourse {
  code: string;
  title: string;
  credits: number;
  offered: 'FALL' | 'SPRING' | 'BOTH';
  difficulty: number;
  prerequisites: string[];
  state: CurriculumState;
  term: string | null;
  grade: number | null;
}

export interface Curriculum {
  student: string;
  totalCredits: number;
  completedCredits: number;
  inProgressCredits: number;
  courses: CurriculumCourse[];
}

export interface Announcement {
  id: number;
  course: string;
  courseName: string;
  subject: string;
  message: string;
  author: string;
  postedAt: string;
}

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ApprovalRequest {
  id: number;
  student: string;
  course: string;
  status: ApprovalStatus;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  note: string | null;
}

/** A user in the advising relation (REQ-ADV-10). */
export interface AdvisingPerson {
  username: string;
  firstname: string;
  lastname: string;
}

/** GET /api/advising/advising: the caller's advisor (null if none) and the students they advise. */
export interface Advising {
  advisor: AdvisingPerson | null;
  advisees: AdvisingPerson[];
}

export interface CourseApprovalSettings {
  course: string;
  credits: number | null;
  approvalRequired: boolean;
}

export interface PasswordPolicy {
  minLength: number;
  minDigits: number;
  minLower: number;
  minUpper: number;
  minNonAlphanumeric: number;
}

export interface PlanPreferences {
  maxCreditsPerTerm: number | null;
}

/** A user on the site administrator's advisor screen (GET /api/advising/advisor-assignments, REQ-ADV-12). */
export interface AdvisorAssignee {
  username: string;
  firstname: string;
  lastname: string;
  suspended: boolean;
  advisor: AdvisingPerson | null;
  assignedAt: string | null;
  assignedBy: string | null;
  adviseeCount: number;
}

// ---- activities and resources (REQ-ACT-01..05, /api/activity)

export type ActivityType = 'QUIZ' | 'FORUM' | 'PAGE' | 'RESOURCE' | 'URL';
export type ActivityCompletion = 'NONE' | 'VIEW' | 'SUBMIT' | 'PASS' | 'POST';
export type GradingMethod = 'HIGHEST' | 'AVERAGE' | 'FIRST' | 'LAST';

/** An activity on the course page. */
export interface ActivitySummary {
  id: number;
  course: string;
  type: ActivityType;
  name: string;
  visible: boolean;
  section: number;
  completion: ActivityCompletion;
  done: boolean;
  openAt: string | null;
  closeAt: string | null;
  url: string | null;
}

export interface ActivityView {
  id: number;
  course: string;
  courseName: string;
  type: ActivityType;
  name: string;
  intro: string;
  visible: boolean;
  section: number;
  completion: ActivityCompletion;
  done: boolean;
  content: string | null;
  url: string | null;
  files: FileView[];
  openAt: string | null;
  closeAt: string | null;
  timeLimitMinutes: number | null;
  attemptsAllowed: number | null;
  gradeMax: number | null;
  gradePass: number | null;
  gradingMethod: GradingMethod | null;
  canManage: boolean;
  timeModified: string;
}

export type QuestionType = 'MULTICHOICE' | 'TRUEFALSE' | 'SHORTANSWER';

export interface QuizChoice {
  id: number;
  text: string;
  correct: boolean | null;
}

export interface QuizQuestion {
  id: number;
  position: number;
  type: QuestionType;
  text: string;
  points: number;
  choices: QuizChoice[];
}

export interface AttemptSummary {
  id: number;
  attemptNumber: number;
  state: 'IN_PROGRESS' | 'FINISHED';
  startedAt: string;
  deadline: string | null;
  finishedAt: string | null;
  points: number | null;
  grade: number | null;
  autoFinished: boolean;
}

export interface QuizView {
  id: number;
  questionCount: number;
  totalPoints: number;
  gradeMax: number | null;
  gradingMethod: GradingMethod | null;
  attemptsAllowed: number | null;
  openAt: string | null;
  closeAt: string | null;
  timeLimitMinutes: number | null;
  attempts: AttemptSummary[];
  quizGrade: number | null;
  canAttempt: boolean;
  refusal: string | null;
  openAttemptId: number | null;
  canManage: boolean;
  canViewReports: boolean;
  hasAttempts: boolean;
  questions: QuizQuestion[] | null;
}

export interface AttemptQuestion {
  id: number;
  type: QuestionType;
  text: string;
  points: number;
  choices: QuizChoice[];
  choiceId: number | null;
  textAnswer: string | null;
  right: boolean | null;
  earned: number | null;
  rightAnswers: string[] | null;
}

export interface AttemptView {
  id: number;
  quizId: number;
  quizName: string;
  course: string;
  student: string;
  studentName: string;
  attemptNumber: number;
  state: 'IN_PROGRESS' | 'FINISHED';
  startedAt: string;
  deadline: string | null;
  finishedAt: string | null;
  secondsLeft: number | null;
  points: number | null;
  totalPoints: number;
  grade: number | null;
  gradeMax: number | null;
  autoFinished: boolean;
  questions: AttemptQuestion[];
}

export interface QuizResultRow {
  username: string;
  fullName: string;
  attempts: number;
  quizGrade: number | null;
  lastFinished: string | null;
  openAttemptId: number | null;
  attemptList: AttemptSummary[];
}

export interface DiscussionSummary {
  id: number;
  subject: string;
  author: string;
  authorName: string;
  timeCreated: string;
  lastPost: string;
  replies: number;
}

export interface ForumView {
  forumId: number;
  canStart: boolean;
  discussions: DiscussionSummary[];
}

export interface ForumPost {
  id: number;
  parentId: number | null;
  author: string;
  authorName: string;
  message: string;
  timeCreated: string;
  timeModified: string;
  canEdit: boolean;
  canDelete: boolean;
}

export interface DiscussionView {
  id: number;
  forumId: number;
  forumName: string;
  course: string;
  subject: string;
  canReply: boolean;
  posts: ForumPost[];
}

// ---- private files (REQ-FIL-08, /api/files/private)

export interface PrivateFolder {
  id: number;
  name: string;
  files: number;
  folders: number;
  timeCreated: string;
}

export interface PrivateFile {
  id: number;
  filename: string;
  mimetype: string;
  size: number;
  timeCreated: string;
  url: string;
}

export interface PrivateListing {
  folderId: number;
  folderName: string;
  path: { id: number; name: string }[];
  folders: PrivateFolder[];
  files: PrivateFile[];
  usedBytes: number;
  quotaBytes: number;
  maxUploadBytes: number;
}

// ---- calendar events (REQ-CAL-01..03, /api/calendar)

export type CalendarEntryType = 'USER' | 'COURSE' | 'SITE';

export interface CalendarEntry {
  id: number;
  type: CalendarEntryType;
  name: string;
  description: string;
  location: string;
  course: string | null;
  courseName: string | null;
  start: string;
  end: string;
  durationMinutes: number;
  repeatId: number | null;
  seriesSize: number;
  owner: string | null;
  ownerName: string | null;
  canEdit: boolean;
}

export interface CalendarOptions {
  user: boolean;
  site: boolean;
  courses: { shortname: string; fullname: string }[];
}

// ---- notifications (REQ-NTF-01..03, /api/notifications)

export type NotificationType =
  | 'ASSIGNMENT_CREATED'
  | 'ASSIGNMENT_SUBMITTED'
  | 'ASSIGNMENT_GRADED'
  | 'GRADE_UPDATED'
  | 'ANNOUNCEMENT'
  | 'ENROLLED'
  | 'APPROVAL_REQUESTED'
  | 'APPROVAL_DECIDED'
  | 'ADVISOR_CHANGED'
  | 'ADVISEE_ADDED'
  | 'FORUM_POST'
  | 'CALENDAR_EVENT';

export interface AppNotification {
  id: number;
  type: NotificationType;
  course: string | null;
  courseName: string | null;
  actor: string | null;
  actorName: string | null;
  params: Record<string, string | number | boolean | null>;
  link: string | null;
  createdAt: string;
  read: boolean;
}

export interface NotificationPage {
  notifications: AppNotification[];
  unread: number;
  next: number | null;
}

export interface NotificationPreference {
  type: NotificationType;
  enabled: boolean;
}
