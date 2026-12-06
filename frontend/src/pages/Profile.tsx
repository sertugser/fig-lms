import { Link } from 'react-router-dom';
import { api, type CourseSummary } from '../api';
import { ArrowIcon } from '../art';
import { courseColor } from '../course-view';
import { t } from '../i18n';
import { useSession } from '../session';
import { useLoad } from '../ui';

/** Who is logged in (Moodle's profile page, read-only here), their courses, and the way to the settings. */
export default function Profile() {
  const { me } = useSession();
  const courses = useLoad(() => api.get<CourseSummary[]>('/api/course/my-courses'), []);
  const user = me!;
  const initials = `${user.firstname.charAt(0)}${user.lastname.charAt(0)}`.toUpperCase();
  return (
    <>
      <header className="hero profile-hero">
        <span className="avatar large" aria-hidden="true">
          {initials}
        </span>
        <div>
          <h1>
            {user.firstname} {user.lastname}
          </h1>
          <p className="muted">{t('profile.title')}</p>
        </div>
      </header>
      <div className="profile-layout">
        <section className="card">
          <dl className="facts profile-facts">
            <div>
              <dt>{t('profile.username')}</dt>
              <dd data-testid="profile-username">{user.username}</dd>
            </div>
            <div>
              <dt>{t('profile.email')}</dt>
              <dd>{user.email || t('profile.noEmail')}</dd>
            </div>
            <div>
              <dt>{t('profile.role')}</dt>
              <dd>{user.siteAdmin ? t('profile.admin') : t('profile.user')}</dd>
            </div>
          </dl>
        </section>
        <section className="card" aria-labelledby="profile-courses">
          <h2 id="profile-courses">{t('profile.courses')}</h2>
          {courses.data && courses.data.length === 0 && <p className="muted">{t('profile.noCourses')}</p>}
          {courses.data && courses.data.length > 0 && (
            <ul className="course-tiles">
              {courses.data.map((c) => (
                <li key={c.shortname} className={`course-tile c${courseColor(c.shortname)}`}>
                  <span className="tile-code">{c.shortname}</span>
                  <Link to={`/courses/${c.shortname}`} className="stretched">
                    {c.fullname}
                  </Link>
                  <ArrowIcon />
                </li>
              ))}
            </ul>
          )}
        </section>
        <nav className="card profile-links" aria-labelledby="profile-more">
          <h2 id="profile-more">{t('profile.links')}</h2>
          <ul>
            <li>
              <Link to="/settings">{t('profile.settings')}</Link>
            </li>
            <li>
              <Link to="/approvals">{t('profile.approvals')}</Link>
            </li>
            <li>
              <Link to="/calendar">{t('profile.calendar')}</Link>
            </li>
            <li>
              <Link to="/plan">{t('profile.plan')}</Link>
            </li>
          </ul>
        </nav>
      </div>
    </>
  );
}
