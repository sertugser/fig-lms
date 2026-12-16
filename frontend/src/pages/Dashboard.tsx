import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { api, type Announcement, type ApprovalRequest, type CourseOverview, type CourseSummary, type PlanningStudents } from '../api';
import { ArrowIcon, EmptyShelfArt } from '../art';
import { AnnouncementList } from '../components/announcements';
import { Badge } from '../components/badge';
import { courseColor, courseTime, sortForToday, type CourseTime } from '../course-view';
import { locale, t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { TermProgress, termMonths } from '../term-progress';
import { useLoad } from '../ui';

/** The courses the user is enrolled in (Moodle's "My courses"), as an answer to "what is on for me today?". */
export default function Dashboard() {
  const { me } = useSession();
  const { data, error } = useLoad(() => api.get<CourseSummary[]>('/api/course/my-courses'), []);
  const planning = useLoad(() => api.get<PlanningStudents>('/api/planning/students'), []);
  const now = new Date();
  // REQ-PLN-17, REQ-CRS-16: the site administrator and advisors do not plan their own terms; the administrator is
  // enrolled in no course, so they see every course of the site instead of an empty list.
  const staff = me?.siteAdmin || planning.data?.staff === true;
  if (me?.siteAdmin) return <AdminDashboard now={now} />;
  return (
    <>
      <section className="today">
        <DateStamp now={now} />
        <div className="today-words">
          <h1>{t('nav.courses')}</h1>
          <p className="greeting">{t('dashboard.welcome', { name: me?.firstname ?? '' })}</p>
          {data && <Summary courses={data} now={now} />}
        </div>
        <div className="quicklinks">
          <Link to="/categories" className="button secondary">
            {t('dashboard.browse')}
          </Link>
          <Link to="/plan" className="button">
            {staff ? t('nav.planning') : t('dashboard.planTerms')}
          </Link>
        </div>
      </section>
      <WaitingApprovals username={me?.username ?? ''} />
      {!data ? (
        error ? <LoadFailed title={t('dashboard.loadFailed')} error={error} /> : <CoursesSkeleton />
      ) : data.length === 0 ? (
        <NoCourses />
      ) : (
        <ul className="course-list">
          {sortForToday(data, now).map((c, i) => (
            <CourseRow key={c.shortname} course={c} time={courseTime(c.startdate, c.enddate, now)} order={i} />
          ))}
        </ul>
      )}
      {data && data.length > 0 && <LatestAnnouncements />}
    </>
  );
}

/** REQ-CRS-16: every course of the site with its category, teachers and students, for the site administrator. */
function AdminDashboard({ now }: { now: Date }) {
  const { me } = useSession();
  const { data, error } = useLoad(() => api.get<CourseOverview[]>('/api/course/admin/courses'), []);
  return (
    <>
      <section className="today">
        <DateStamp now={now} />
        <div className="today-words">
          <h1>{t('dashboard.adminTitle')}</h1>
          <p className="greeting">{t('dashboard.welcome', { name: me?.firstname ?? '' })}</p>
          {data && <p className="lead">{t('dashboard.adminLead', { n: data.length })}</p>}
        </div>
        <div className="quicklinks">
          <Link to="/admin/courses/new" className="button secondary">
            {t('dashboard.adminNewCourse')}
          </Link>
          <Link to="/plan" className="button">
            {t('nav.planning')}
          </Link>
        </div>
      </section>
      {!data ? (
        error ? <LoadFailed title={t('dashboard.loadFailed')} error={error} /> : <CoursesSkeleton />
      ) : (
        <div className="scroll curriculum" role="region" aria-label={t('dashboard.adminTitle')} tabIndex={0}>
          <table data-testid="admin-courses">
            <thead>
              <tr>
                <th scope="col">{t('plan.col.code')}</th>
                <th scope="col">{t('plan.col.course')}</th>
                <th scope="col">{t('dashboard.col.category')}</th>
                <th scope="col">{t('dashboard.col.teachers')}</th>
                <th scope="col">{t('dashboard.col.students')}</th>
                <th scope="col">{t('dashboard.col.dates')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.shortname} className={`c${courseColor(c.shortname)}`}>
                  <th scope="row">
                    <Link to={`/courses/${c.shortname}`}>{c.shortname}</Link>
                  </th>
                  <td>
                    {c.fullname} {!c.visible && <Badge tone="warning">{t('dashboard.hidden')}</Badge>}
                  </td>
                  <td data-label={t('dashboard.col.category')}>{c.category}</td>
                  <td data-label={t('dashboard.col.teachers')}>{c.teachers.length > 0 ? c.teachers.join(', ') : '–'}</td>
                  <td data-label={t('dashboard.col.students')}>{c.students}</td>
                  <td className="tight" data-label={t('dashboard.col.dates')}>
                    {termMonths(c) || '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function DateStamp({ now }: { now: Date }) {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), options).format(now);
  return (
    <time className="datestamp" dateTime={now.toISOString().slice(0, 10)}>
      <span className="datestamp-day">{part({ day: 'numeric' })}</span>
      <span className="datestamp-rest">
        <strong>{part({ weekday: 'long' })}</strong>
        <span>{part({ month: 'long', year: 'numeric' })}</span>
      </span>
    </time>
  );
}

function Summary({ courses, now }: { courses: CourseSummary[]; now: Date }) {
  const running = courses.filter((c) => courseTime(c.startdate, c.enddate, now).phase === 'running').length;
  return (
    <p className="lead">
      {courses.length === 1 ? t('dashboard.enrolledOne') : t('dashboard.enrolledMany', { n: courses.length })}
      {running > 0 && (running === 1 ? t('dashboard.runningOne') : t('dashboard.runningMany', { n: running }))}
    </p>
  );
}

function CourseRow({ course: c, time, order }: { course: CourseSummary; time: CourseTime; order: number }) {
  return (
    <li className={`course-row c${courseColor(c.shortname)} is-${time.phase}`} style={{ '--order': order } as CSSProperties}>
      <Link to={`/courses/${c.shortname}`} className="course-link">
        <span className="course-code">{c.shortname}</span>
        <span className="course-main">
          <strong className="course-title">{c.fullname}</strong>
          {termMonths(c) && <span className="course-term">{termMonths(c)}</span>}
          {!c.visible && <Badge tone="warning">{t('dashboard.hidden')}</Badge>}
        </span>
        <TermProgress time={time} />
        <ArrowIcon />
      </Link>
    </li>
  );
}

function CoursesSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        {t('common.loading')}
      </p>
      <ul className="course-list" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="course-row skeleton">
            <span className="course-link">
              <span className="course-code" />
              <span className="course-main">
                <span className="bone wide" />
                <span className="bone" />
              </span>
              <span className="progress">
                <span className="bone" />
                <span className="bone wide" />
              </span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function NoCourses() {
  return (
    <section className="state">
      <EmptyShelfArt />
      <div>
        <h2>{t('dashboard.noCourses')}</h2>
        <p>
          {t('dashboard.noCoursesText')} <Link to="/categories">{t('dashboard.noCoursesLink')}</Link>.
        </p>
      </div>
    </section>
  );
}

/** The newest announcements of the user's courses (REQ-CRS-11). Nothing is shown when there are none. */
function LatestAnnouncements() {
  const { data } = useLoad(() => api.get<Announcement[]>('/api/course/announcements?limit=3'), []);
  if (!data || data.length === 0) return null;
  return (
    <section className="announcements" aria-labelledby="latest-announcements">
      <h2 id="latest-announcements">{t('dashboard.announcements')}</h2>
      <AnnouncementList items={data} showCourse />
    </section>
  );
}

/** For an advisor: how many approval requests wait for them (REQ-ADV-10). Nothing is shown when none do. */
function WaitingApprovals({ username }: { username: string }) {
  const { data } = useLoad(() => api.get<ApprovalRequest[]>('/api/advising/approvals'), [username]);
  const waiting = (data ?? []).filter((r) => r.status === 'PENDING' && r.student !== username).length;
  if (waiting === 0) return null;
  return (
    <div className="alert info waiting-approvals">
      <span>{waiting === 1 ? t('dashboard.approvalsWaitingOne') : t('dashboard.approvalsWaitingMany', { n: waiting })}</span>{' '}
      <Link to="/approvals">{t('dashboard.openApprovals')}</Link>
    </div>
  );
}
