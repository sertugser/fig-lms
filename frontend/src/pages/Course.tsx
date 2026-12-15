import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  api,
  type ActivitySummary,
  type ApprovalRequest,
  type Assignment,
  type CourseAccess,
  type CourseApprovalSettings,
  type CourseDetails,
  type Section,
} from '../api';
import { EnrolArt } from '../art';
import { CAN, courseAccess, has } from '../capabilities';
import { CourseAnnouncements } from '../components/announcements';
import { MyCompletion } from '../components/completion';
import { PrerequisiteInfo } from '../components/prerequisite-info';
import { CourseSections } from '../components/course-sections';
import { ActivityChooser } from '../components/activity-chooser';
import { courseColor, courseTime } from '../course-view';
import { t } from '../i18n';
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
  const { details, access, settings, assignments, activities, request, sections } = course.data;
  const options = details.options;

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
            {options.summary && <p className="course-summary">{options.summary}</p>}
            {options.tags.length > 0 && (
              <ul className="tag-list" aria-label={t('courseForm.tags')}>
                {options.tags.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
            )}
          </div>
          <TermProgress time={courseTime(startdate, enddate, new Date())} />
          {access && <CourseActions access={access} shortname={shortname} />}
        </header>
        <div>
          {enrolled && <Notice>{t('course.enrolled', { course: details.course.shortname })}</Notice>}
          {!access ? (
            <EnrolOptions error={enrolError}>
              <PrerequisiteInfo course={shortname} username={username} />
              {settings.approvalRequired ? (
                <ApprovalStep course={shortname} request={request} onEnrol={enrolMe} onRequested={course.reload} />
              ) : (
                <button onClick={enrolMe}>{t('course.enrolMe')}</button>
              )}
            </EnrolOptions>
          ) : (
            <>
              {!has(access, CAN.viewCompletion) && <MyCompletion course={shortname} username={username} />}
              <CourseSections
                course={shortname}
                format={options.format}
                sections={sections}
                assignments={assignments}
                activities={activities}
                showDates={options.showActivityDates}
                canEdit={has(access, CAN.updateCourse)}
                canAddActivities={has(access, CAN.manageActivities)}
                onChange={course.reload}
              />
              <CourseAnnouncements course={shortname} canPost={has(access, CAN.addNews)} limit={options.newsItems} />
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
      {has(access, CAN.viewParticipants) && (
        <Link className="button secondary" to={`/courses/${shortname}/participants`}>
          {t('course.participants')}
        </Link>
      )}
      {has(access, CAN.updateCourse) && (
        <Link className="button secondary" to={`/courses/${shortname}/settings`}>
          {t('course.settings')}
        </Link>
      )}
      {has(access, CAN.manageGroups) && (
        <Link className="button secondary" to={`/courses/${shortname}/groups`}>
          {t('groups.title')}
        </Link>
      )}
      {has(access, CAN.viewCompletion) && (
        <Link className="button secondary" to={`/courses/${shortname}/completion`}>
          {t('completion.report')}
        </Link>
      )}
      {has(access, CAN.manageActivities) && (
        <Link className="button secondary" to={`/courses/${shortname}/assignments/new`}>
          {t('course.addAssignment')}
        </Link>
      )}
      {has(access, CAN.manageActivities) && <ActivityChooser course={shortname} section={0} />}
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
  const [assignments, sections, activities] = access
    ? await Promise.all([
        api.get<Assignment[]>(`/api/assignment/courses/${c}/assignments`),
        api.get<Section[]>(`/api/course/courses/${c}/sections`),
        api.get<ActivitySummary[]>(`/api/activity/courses/${c}/activities`),
      ])
    : [[], [], []];
  const request = !access && settings.approvalRequired ? await myRequest(username, shortname) : null;
  return { details, access, settings, assignments, sections, activities, request };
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
