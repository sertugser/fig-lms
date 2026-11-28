import { Link } from 'react-router-dom';
import { api, type CourseSummary } from '../api';
import { useSession } from '../session';
import { Loading, useLoad } from '../ui';

/** The courses the user is enrolled in (Moodle's "My courses"). */
export default function Dashboard() {
  const { me } = useSession();
  const { data, error } = useLoad(() => api.get<CourseSummary[]>('/api/course/my-courses'), []);
  return (
    <>
      <h1>My courses</h1>
      {!data ? (
        <Loading error={error} />
      ) : data.length === 0 ? (
        <p>
          You are not enrolled in any course. Find one in the <Link to="/categories">course categories</Link>.
        </p>
      ) : (
        <ul className="cards">
          {data.map((c) => (
            <li key={c.shortname} className="card">
              <Link to={`/courses/${c.shortname}`}>
                <strong>{c.fullname}</strong>
              </Link>
              <div className="muted">
                {c.shortname}
                {!c.visible && ' · hidden from students'}
              </div>
            </li>
          ))}
        </ul>
      )}
      {me?.siteAdmin && <p className="muted">You are the site administrator: every course is open to you.</p>}
    </>
  );
}
