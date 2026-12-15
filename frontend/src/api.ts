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

export type PlanGoal = 'FINISH_EARLY' | 'BALANCED';

/** Why a planned course is in its term (REQ-PLN-15). */
export interface PlanWhy {
  reason: 'PINNED' | 'EARLIEST' | 'LATER';
  after: string[];
  offered: 'FALL' | 'SPRING' | 'BOTH';
  cause: 'CREDIT_LIMIT' | 'PREFERENCE' | 'HARD_COURSES' | 'BALANCE' | null;
  earliest: string | null;
}

export interface PlannedCourse {
  code: string;
  title: string;
  credits: number;
  difficulty: number;
  pinned: boolean;
  why: PlanWhy;
}

export interface PlanTerm {
  term: string;
  credits: number;
  skipped: boolean;
  courses: PlannedCourse[];
}

export type PinProblem = 'OUTSIDE_PLAN' | 'NOT_OFFERED' | 'PREREQUISITE_NOT_BEFORE' | 'CREDIT_LIMIT';

export interface StudyPlan {
  student: string;
  firstTerm: string;
  creditLimit: number;
  valid: boolean;
  completed: string[];
  terms: PlanTerm[];
  unplanned: { code: string; title: string; credits: number; reason: string; message: string }[];
  warnings: string[];
  settings: PlanPreferences;
  /** Course code -> the term the student pinned it to. */
  pins: Record<string, string>;
  pinConflicts: { code: string; term: string; problems: PinProblem[] }[];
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
  terms: number;
  spreadHardCourses: boolean;
  goal: PlanGoal;
  skippedTerms: string[];
}

/** One course of the curriculum as its editors see it (GET /api/planning/curriculum, REQ-PLN-16). */
export interface CurriculumEntry {
  code: string;
  title: string;
  credits: number;
  offered: 'FALL' | 'SPRING' | 'BOTH';
  difficulty: number;
  prerequisites: string[];
  /** The course exists in the course module; it cannot be removed from the curriculum. */
  linked: boolean;
  requiredBy: string[];
}

export interface CurriculumEditorView {
  canEdit: boolean;
  creditLimit: number;
  totalCredits: number;
  courses: CurriculumEntry[];
}

/** REQ-PLN-17: whose plans the caller may open (GET /api/planning/students). */
export interface PlanningStudents {
  /** The site administrator or an advisor: the plan page lets them choose a student. */
  staff: boolean;
  /** May change the chosen student's plan settings and pins (the site administrator). */
  mayChange: boolean;
  students: { username: string; fullName: string }[];
}

/** One course of the site as the site administrator's overview shows it (GET /api/course/admin/courses, REQ-CRS-16). */
export interface CourseOverview {
  shortname: string;
  fullname: string;
  category: string;
  visible: boolean;
  startdate: string;
  enddate: string | null;
  teachers: string[];
  students: number;
}
