import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { api, type CourseSummary } from '../api';
import { ArrowIcon, EmptyShelfArt } from '../art';
import { Badge } from '../components/badge';
import { courseColor, courseTime, sortForToday, type CourseTime } from '../course-view';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { TermProgress, termMonths } from '../term-progress';
import { useLoad } from '../ui';

/** The courses the user is enrolled in (Moodle's "My courses"), as an answer to "what is on for me today?". */
export default function Dashboard() {
  const { me } = useSession();
  const { data, error } = useLoad(() => api.get<CourseSummary[]>('/api/course/my-courses'), []);
  const now = new Date();
  return (
    <>
      <section className="today">
        <DateStamp now={now} />
        <div className="today-words">
          <h1>My courses</h1>
          <p className="greeting">Welcome back, {me?.firstname}</p>
          {data && <Summary courses={data} now={now} />}
        </div>
        <div className="quicklinks">
          <Link to="/categories" className="button secondary">
            Browse courses
          </Link>
          <Link to="/plan" className="button">
            Plan my terms
          </Link>
        </div>
      </section>
      {!data ? (
        error ? <LoadFailed title="Your courses did not load" error={error} /> : <CoursesSkeleton />
      ) : data.length === 0 ? (
        <NoCourses />
      ) : (
        <ul className="course-list">
          {sortForToday(data, now).map((c, i) => (
            <CourseRow key={c.shortname} course={c} time={courseTime(c.startdate, c.enddate, now)} order={i} />
          ))}
        </ul>
      )}
      {me?.siteAdmin && <p className="muted">You are the site administrator: every course is open to you.</p>}
    </>
  );
}

function DateStamp({ now }: { now: Date }) {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', options).format(now);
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
      {courses.length === 1 ? 'You are enrolled in 1 course.' : `You are enrolled in ${courses.length} courses.`}
      {running > 0 && ` ${running === 1 ? '1 is' : `${running} are`} running this week: open one to see what is due.`}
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
          {!c.visible && <Badge tone="warning">Hidden from students</Badge>}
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
        Loading…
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
        <h2>No courses yet</h2>
        <p>
          You are not enrolled in any course. Find one in the <Link to="/categories">course categories</Link>.
        </p>
      </div>
    </section>
  );
}
