import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Assignment, type CourseDetails } from '../api';
import { CAN, courseAccess, has } from '../capabilities';
import { dateTime } from '../format';
import { ErrorBox, Loading, Notice, useLoad } from '../ui';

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

  if (!course.data) return <Loading error={course.error} />;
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

  return (
    <>
      <p className="crumbs">
        <Link to="/categories">Course categories</Link> / {details.course.shortname}
      </p>
      <h1>{details.course.fullname}</h1>
      {details.contacts.length > 0 && <p className="muted">{details.contacts.join(' · ')}</p>}
      {enrolled && <Notice>You are enrolled in {details.course.shortname}.</Notice>}

      {!access ? (
        <section className="card">
          <h2>Enrolment options</h2>
          <p>You are not enrolled in this course.</p>
          <ErrorBox error={enrolError} />
          <button onClick={enrolMe}>Enrol me</button>
        </section>
      ) : (
        <>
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
          <h2>Assignments</h2>
          {assignments.length === 0 ? (
            <p className="muted">No assignments yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Assignment</th>
                  <th>Due</th>
                  <th>Cut-off</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {a.available ? <Link to={`/assignments/${a.id}`}>{a.name}</Link> : <span>{a.name}</span>}
                      {!a.available && <div className="muted">Not available: {a.availabilityInfo}</div>}
                    </td>
                    <td>{dateTime(a.dueDate)}</td>
                    <td>{dateTime(a.cutoffDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </>
  );
}
