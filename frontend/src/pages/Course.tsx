import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  api,
  type ApprovalRequest,
  type Assignment,
  type CourseAccess,
  type CourseApprovalSettings,
  type CourseDetails,
} from '../api';
import { EmptyCalendarArt, EnrolArt } from '../art';
import { CAN, courseAccess, has } from '../capabilities';
import { CourseAnnouncements } from '../components/announcements';
import { Badge } from '../components/badge';
import { courseColor, courseTime } from '../course-view';
import { dueState, groupByDue } from '../due';
import { dateTime, duration, isSet } from '../format';
import { locale, t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { TermProgress, termMonths } from '../term-progress';
import { ErrorBox, Notice, useLoad } from '../ui';

/**
 * A course: its assignments and announcements when the user may enter it, otherwise the enrolment options, with the
 * advisor approval when the course asks for one (REQ-CRS-03, REQ-CRS-11, REQ-ADV-09, REQ-ADV-10).
 */
export default function Course() {
  const { shortname = '' } = useParams();
  const { me } = useSession();
  const username = me?.username ?? '';
  const course = useLoad(() => loadCourse(shortname, username), [shortname, username]);
  const [enrolError, setEnrolError] = useState<unknown>(null);
  const [enrolled, setEnrolled] = useState(false);
  useEffect(() => {
    setEnrolError(null);
    setEnrolled(false);
  }, [shortname]);

  if (!course.data) return course.error ? <LoadFailed title={t('course.loadFailed')} error={course.error} /> : <CourseSkeleton />;
  const { details, access, settings, assignments, request } = course.data;

  async function enrolMe() {
    setEnrolError(null);
    try {
      await api.post(`/api/course/courses/${encodeURIComponent(shortname)}/self-enrolment`, {});
      setEnrolled(true);
      course.reload();
    } catch (e) {
      setEnrolError(e);
    }
  }

  const { startdate, enddate } = details.course;
  const months = termMonths(details.course);
  return (
    <div className={`c${courseColor(details.course.shortname)}`}>
      <p className="crumbs">
        <Link to="/categories">{t('common.courseCategories')}</Link> / {details.course.shortname}
      </p>
      <div className="course-layout">
        <header className="hero course-hero">
          <div>
            <h1>{details.course.fullname}</h1>
            {details.contacts.length > 0 && <p>{details.contacts.map(contact).join(' · ')}</p>}
            {months && <p className="muted">{months}</p>}
          </div>
          <TermProgress time={courseTime(startdate, enddate, new Date())} />
          {access && <CourseActions access={access} shortname={shortname} />}
        </header>
        <div>
          {enrolled && <Notice>{t('course.enrolled', { course: details.course.shortname })}</Notice>}
          {!access ? (
            <EnrolOptions error={enrolError}>
              {settings.approvalRequired ? (
                <ApprovalStep course={shortname} request={request} onEnrol={enrolMe} onRequested={course.reload} />
              ) : (
                <button onClick={enrolMe}>{t('course.enrolMe')}</button>
              )}
            </EnrolOptions>
          ) : (
            <>
              <Assignments assignments={assignments} />
              <CourseAnnouncements course={shortname} canPost={has(access, CAN.addNews)} />
              {has(access, CAN.updateCourse) && <CourseSettingsPanel settings={settings} onChange={course.reload} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CourseActions({ access, shortname }: { access: CourseAccess; shortname: string }) {
  return (
    <div className="actions">
      {(has(access, CAN.viewOwnGrades) || has(access, CAN.viewAllGrades)) && (
        <Link className="button secondary" to={`/courses/${shortname}/grades`}>
          {t('common.grades')}
        </Link>
      )}
      {has(access, CAN.manageActivities) && (
        <Link className="button" to={`/courses/${shortname}/assignments/new`}>
          {t('course.addAssignment')}
        </Link>
      )}
    </div>
  );
}

function EnrolOptions({ error, children }: { error: unknown; children: ReactNode }) {
  return (
    <section className="state enrol">
      <EnrolArt />
      <div>
        <h2>{t('course.enrolOptions')}</h2>
        <p>{t('course.notEnrolled')}</p>
        <ErrorBox error={error} />
        {children}
      </div>
    </section>
  );
}

/** The backend words a course contact as "Teacher: <name>"; in another language the UI words it. */
const contact = (text: string) => (text.startsWith('Teacher: ') ? t('course.teacher', { name: text.slice('Teacher: '.length) }) : text);

/** The course, what the caller may do there, its assignments, and the caller's approval request when it needs one. */
async function loadCourse(shortname: string, username: string) {
  const c = encodeURIComponent(shortname);
  const [details, access, settings] = await Promise.all([
    api.get<CourseDetails>(`/api/course/courses/${c}`),
    courseAccess(shortname),
    api.get<CourseApprovalSettings>(`/api/advising/courses/${c}/settings`),
  ]);
  const assignments = access ? await api.get<Assignment[]>(`/api/assignment/courses/${c}/assignments`) : [];
  const request = !access && settings.approvalRequired ? await myRequest(username, shortname) : null;
  return { details, access, settings, assignments, request };
}

/** The caller's newest approval request for the course, if any. */
async function myRequest(username: string, course: string): Promise<ApprovalRequest | null> {
  const all = await api.get<ApprovalRequest[]>('/api/advising/approvals');
  return all.filter((r) => r.student === username && r.course === course).sort((a, b) => b.id - a.id)[0] ?? null;
}

/** REQ-ADV-10: ask the advisor first; once approved, enrol as usual. */
function ApprovalStep({
  course,
  request,
  onEnrol,
  onRequested,
}: {
  course: string;
  request: ApprovalRequest | null;
  onEnrol: () => void;
  onRequested: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const [sent, setSent] = useState(false);
  async function ask() {
    setError(null);
    try {
      await api.post('/api/advising/approvals', { course });
      setSent(true);
      onRequested();
    } catch (e) {
      setError(e);
    }
  }
  if (request?.status === 'APPROVED') {
    return (
      <>
        <p data-testid="approval-state">{t('course.requestApproved')}</p>
        <button onClick={onEnrol}>{t('course.enrolMe')}</button>
      </>
    );
  }
  return (
    <>
      {sent && <Notice>{t('course.requestSent')}</Notice>}
      <p className="alert warn">{t('course.approvalNeeded')}</p>
      <ErrorBox error={error} />
      {request?.status === 'PENDING' ? (
        <p data-testid="approval-state">{t('course.requestPending')}</p>
      ) : (
        <>
          {request?.status === 'REJECTED' && (
            <p data-testid="approval-state">
              {t('course.requestRejected')}
              {request.note && ` “${request.note}”`}
            </p>
          )}
          <button onClick={ask}>{t('course.askAdvisor')}</button>
        </>
      )}
    </>
  );
}

/** Staff with moodle/course:update: does self enrolment need the advisor's approval (REQ-ADV-10)? */
function CourseSettingsPanel({ settings, onChange }: { settings: CourseApprovalSettings; onChange: () => void }) {
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  async function toggle(required: boolean) {
    setError(null);
    try {
      await api.put(`/api/advising/courses/${encodeURIComponent(settings.course)}/approval`, { required });
      setNotice(required ? t('course.approvalOn') : t('course.approvalOff'));
      onChange();
    } catch (e) {
      setError(e);
    }
  }
  return (
    <section className="card course-settings" aria-labelledby="course-settings-title">
      <h2 id="course-settings-title">{t('course.settings')}</h2>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      <label className="inline">
        <input type="checkbox" checked={settings.approvalRequired} onChange={(e) => toggle(e.target.checked)} />{' '}
        {t('course.approvalToggle')}
      </label>
    </section>
  );
}

/** What is due in this course: the next one first and large, then the others by date. Each appears once. */
function Assignments({ assignments }: { assignments: Assignment[] }) {
  const now = new Date();
  const groups = groupByDue(assignments, now);
  return (
    <>
      <h2>{t('course.assignments')}</h2>
      {assignments.length === 0 ? (
        <section className="state">
          <EmptyCalendarArt />
          <p className="muted">{t('course.noAssignments')}</p>
        </section>
      ) : (
        <>
          {groups.next ? <NextUp assignment={groups.next} now={now} /> : <p className="muted">{t('course.nothingAhead')}</p>}
          <DueList title={t('course.comingUp')} assignments={groups.upcoming} now={now} />
          <DueList title={t('course.noDueDate')} assignments={groups.undated} now={now} />
          <DueList title={t('course.pastDue')} assignments={groups.past} now={now} />
        </>
      )}
    </>
  );
}

const dates = (a: Assignment) =>
  [
    isSet(a.dueDate) ? t('course.dueOn', { date: dateTime(a.dueDate) }) : t('course.noDueDate'),
    isSet(a.cutoffDate) ? t('course.cutoffOn', { date: dateTime(a.cutoffDate) }) : t('course.noCutoff'),
  ].join(' · ');

function NextUp({ assignment: a, now }: { assignment: Assignment; now: Date }) {
  const seconds = (new Date(a.dueDate ?? now).getTime() - now.getTime()) / 1000;
  return (
    <article className="next-up">
      <p className="next-up-when">{t('course.dueIn', { time: duration(seconds) })}</p>
      <h3>
        <Link to={`/assignments/${a.id}`} className="stretched">
          {a.name}
        </Link>
      </h3>
      <p className="muted">{dates(a)}</p>
    </article>
  );
}

function DueList({ title, assignments, now }: { title: string; assignments: Assignment[]; now: Date }) {
  if (assignments.length === 0) return null;
  return (
    <>
      <h3 className="due-title">{title}</h3>
      <ul className="due-list">
        {assignments.map((a) => (
          <DueRow key={a.id} assignment={a} now={now} />
        ))}
      </ul>
    </>
  );
}

function DueRow({ assignment: a, now }: { assignment: Assignment; now: Date }) {
  const state = dueState(a, now);
  return (
    <li className={`due-row is-${state}`}>
      <DateLeaf iso={a.dueDate} />
      <div className="due-words">
        {a.available ? (
          <Link to={`/assignments/${a.id}`} className="stretched">
            {a.name}
          </Link>
        ) : (
          <span className="due-name">{a.name}</span>
        )}
        {!a.available && <span className="muted">{t('course.notAvailable', { info: a.availabilityInfo })}</span>}
        <span className="muted">{dates(a)}</span>
      </div>
      {state === 'closed' && <Badge>{t('course.cutoffPassed')}</Badge>}
      {state === 'past' && <Badge tone="danger">{t('course.pastDue')}</Badge>}
    </li>
  );
}

/** The due day as a calendar leaf; the full date is written next to it, so this is decoration. */
function DateLeaf({ iso }: { iso: string | null }) {
  const date = isSet(iso) ? new Date(iso) : null;
  return (
    <span className="date-leaf" aria-hidden="true">
      {date && <span>{date.toLocaleDateString(locale(), { month: 'short' })}</span>}
      <b>{date ? date.getDate() : '–'}</b>
    </span>
  );
}

function CourseSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        {t('common.loading')}
      </p>
      <div aria-hidden="true">
        <div className="hero">
          <span className="bone wide" />
          <span className="bone" />
        </div>
        <ul className="due-list">
          {[0, 1, 2].map((i) => (
            <li key={i} className="due-row">
              <span className="date-leaf" />
              <div className="due-words">
                <span className="bone wide" />
                <span className="bone" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
