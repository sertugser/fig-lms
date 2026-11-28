import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { api, type CourseSummary } from '../api';
import { isSet } from '../format';
import { useSession } from '../session';
import { Loading, useLoad } from '../ui';

/** Hues that sit well with the green accent; each course always gets the same one. */
const HUES = [152, 200, 228, 262, 28, 336, 176];

function hue(shortname: string): number {
  let h = 0;
  for (const ch of shortname) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return HUES[h % HUES.length];
}

function term(c: CourseSummary): string {
  const month = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  if (!isSet(c.startdate)) return '';
  return isSet(c.enddate) ? `${month(c.startdate)} – ${month(c.enddate)}` : `From ${month(c.startdate)}`;
}

/** The courses the user is enrolled in (Moodle's "My courses"). */
export default function Dashboard() {
  const { me } = useSession();
  const { data, error } = useLoad(() => api.get<CourseSummary[]>('/api/course/my-courses'), []);
  return (
    <>
      <section className="welcome">
        <div>
          <p className="eyebrow">Welcome back, {me?.firstname}</p>
          <h1>My courses</h1>
          {data && (
            <p className="muted">
              {data.length === 1 ? 'You are enrolled in 1 course.' : `You are enrolled in ${data.length} courses.`}
            </p>
          )}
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
        <Loading error={error} />
      ) : data.length === 0 ? (
        <div className="empty card">
          <strong>No courses yet</strong>
          <p className="muted">
            You are not enrolled in any course. Find one in the <Link to="/categories">course categories</Link>.
          </p>
        </div>
      ) : (
        <ul className="cards courses">
          {data.map((c) => (
            <li key={c.shortname} className="card course-card">
              <Link to={`/courses/${c.shortname}`} className="course-link">
                <span className="course-banner" style={{ '--hue': hue(c.shortname) } as CSSProperties} aria-hidden="true">
                  {c.shortname}
                </span>
                <span className="course-body">
                  <strong className="course-title">{c.fullname}</strong>
                  <span className="course-meta">
                    <span className="chip">{c.shortname}</span>
                    {term(c) && <span className="muted">{term(c)}</span>}
                  </span>
                  {!c.visible && <span className="tag">Hidden from students</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {me?.siteAdmin && <p className="muted">You are the site administrator: every course is open to you.</p>}
    </>
  );
}
