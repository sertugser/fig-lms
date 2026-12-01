import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Assignment, type CourseDetails } from '../api';
import { EmptyCalendarArt, EnrolArt } from '../art';
import { CAN, courseAccess, has } from '../capabilities';
import { Badge } from '../components/badge';
import { courseColor, courseTime } from '../course-view';
import { dueState, groupByDue } from '../due';
import { dateTime, duration, isSet } from '../format';
import { LoadFailed } from '../load-failed';
import { TermProgress, termMonths } from '../term-progress';
import { ErrorBox, Notice, useLoad } from '../ui';

/** A course: its assignments when the user may enter it, otherwise the enrolment options (REQ-CRS-03, REQ-ADV-09). */
export default function Course() {
  const { shortname = '' } = useParams();
  const course = useLoad(
    async () => {
      const [details, access] = await Promise.all([
        api.get<CourseDetails>(`/api/course/courses/${encodeURIComponent(shortname)}`),
        courseAccess(shortname),
      ]);
      const assignments = access
        ? await api.get<Assignment[]>(`/api/assignment/courses/${encodeURIComponent(shortname)}/assignments`)
        : [];
      return { details, access, assignments };
    },
    [shortname],
  );
  const [enrolError, setEnrolError] = useState<unknown>(null);
  const [enrolled, setEnrolled] = useState(false);
  useEffect(() => {
    setEnrolError(null);
    setEnrolled(false);
  }, [shortname]);

  if (!course.data) return course.error ? <LoadFailed title="This course did not load" error={course.error} /> : <CourseSkeleton />;
  const { details, access, assignments } = course.data;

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
        <Link to="/categories">Course categories</Link> / {details.course.shortname}
      </p>
      <div className="course-layout">
        <header className="hero course-hero">
          <div>
            <h1>{details.course.fullname}</h1>
            {details.contacts.length > 0 && <p>{details.contacts.join(' · ')}</p>}
            {months && <p className="muted">{months}</p>}
          </div>
          <TermProgress time={courseTime(startdate, enddate, new Date())} />
          {access && (
            <div className="actions">
              {(has(access, CAN.viewOwnGrades) || has(access, CAN.viewAllGrades)) && (
                <Link className="button secondary" to={`/courses/${shortname}/grades`}>
                  Grades
                </Link>
              )}
              {has(access, CAN.manageActivities) && (
                <Link className="button" to={`/courses/${shortname}/assignments/new`}>
                  Add an assignment
                </Link>
              )}
            </div>
          )}
        </header>
        <div>
          {enrolled && <Notice>You are enrolled in {details.course.shortname}.</Notice>}
          {!access ? (
            <section className="state enrol">
              <EnrolArt />
              <div>
                <h2>Enrolment options</h2>
                <p>You are not enrolled in this course.</p>
                <ErrorBox error={enrolError} />
                <button onClick={enrolMe}>Enrol me</button>
              </div>
            </section>
          ) : (
            <Assignments assignments={assignments} />
          )}
        </div>
      </div>
    </div>
  );
}

/** What is due in this course: the next one first and large, then the others by date. Each appears once. */
function Assignments({ assignments }: { assignments: Assignment[] }) {
  const now = new Date();
  const groups = groupByDue(assignments, now);
  return (
    <>
      <h2>Assignments</h2>
      {assignments.length === 0 ? (
        <section className="state">
          <EmptyCalendarArt />
          <p className="muted">No assignments yet.</p>
        </section>
      ) : (
        <>
          {groups.next ? <NextUp assignment={groups.next} now={now} /> : <p className="muted">Nothing is due ahead.</p>}
          <DueList title="Coming up" assignments={groups.upcoming} now={now} />
          <DueList title="No due date" assignments={groups.undated} now={now} />
          <DueList title="Past due" assignments={groups.past} now={now} />
        </>
      )}
    </>
  );
}

const dates = (a: Assignment) =>
  [
    isSet(a.dueDate) ? `Due ${dateTime(a.dueDate)}` : 'No due date',
    isSet(a.cutoffDate) ? `Cut-off ${dateTime(a.cutoffDate)}` : 'No cut-off',
  ].join(' · ');

function NextUp({ assignment: a, now }: { assignment: Assignment; now: Date }) {
  const seconds = (new Date(a.dueDate ?? now).getTime() - now.getTime()) / 1000;
  return (
    <article className="next-up">
      <p className="next-up-when">Due in {duration(seconds)}</p>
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
        {!a.available && <span className="muted">Not available: {a.availabilityInfo}</span>}
        <span className="muted">{dates(a)}</span>
      </div>
      {state === 'closed' && <Badge>Cut-off passed</Badge>}
      {state === 'past' && <Badge tone="danger">Past due</Badge>}
    </li>
  );
}

/** The due day as a calendar leaf; the full date is written next to it, so this is decoration. */
function DateLeaf({ iso }: { iso: string | null }) {
  const date = isSet(iso) ? new Date(iso) : null;
  return (
    <span className="date-leaf" aria-hidden="true">
      {date && <span>{date.toLocaleDateString(undefined, { month: 'short' })}</span>}
      <b>{date ? date.getDate() : '–'}</b>
    </span>
  );
}

function CourseSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        Loading…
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
