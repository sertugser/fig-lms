import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { SessionProvider, useSession } from './session';
import { ErrorBox } from './ui';
import { Logo } from './logo';
import { EmptyShelfArt, NavIcon } from './art';
import { AppearanceButton } from './components/appearance-sheet';
import { TOAST_REGION } from './components/toast';
import { ThemeProvider } from './theme/theme-context';
import { LanguageProvider, t } from './i18n';
import Appearance from './pages/Appearance';
import ThemePreview from './pages/ThemePreview';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Categories from './pages/Categories';
import Course from './pages/Course';
import NewAssignment, { EditAssignment } from './pages/NewAssignment';
import AssignmentPage from './pages/AssignmentPage';
import NewActivity, { EditActivity } from './pages/ActivityForm';
import ActivityPage from './pages/ActivityPage';
import Discussion from './pages/Discussion';
import QuizAttempt from './pages/QuizAttempt';
import PrivateFiles from './pages/PrivateFiles';
import Notifications from './pages/Notifications';
import { NotificationBell } from './components/notification-bell';
import SubmissionDetail from './pages/SubmissionDetail';
import Grades from './pages/Grades';
import Plan from './pages/Plan';
import Calendar from './pages/Calendar';
import Approvals from './pages/Approvals';
import Profile from './pages/Profile';
import Participants from './pages/Participants';
import CourseSettings from './pages/CourseSettings';
import NewCourse from './pages/NewCourse';
import Users from './pages/Users';
import AdvisorAssignments from './pages/AdvisorAssignments';
import Groups from './pages/Groups';
import { CourseLanguage } from './course-language';
import Gradebook from './pages/Gradebook';
import CompletionReport from './pages/CompletionReport';
import ManageCategories from './pages/ManageCategories';
import Settings from './pages/Settings';

export default function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <LanguageProvider>
          <Shell />
        </LanguageProvider>
      </SessionProvider>
      <div id={TOAST_REGION} className="toasts" />
    </ThemeProvider>
  );
}

function Shell() {
  const { me, loading, startError, logout } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  if (loading) {
    return (
      <div className="splash" role="status">
        <Logo height={40} />
        <span className="muted">{t('common.loading')}</span>
      </div>
    );
  }
  if (!me && location.pathname !== '/login') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!me) {
    return (
      <>
        {startError != null && (
          <div className="page">
            <ErrorBox error={startError} />
          </div>
        )}
        <Login />
      </>
    );
  }
  const initials = `${me.firstname.charAt(0)}${me.lastname.charAt(0)}`.toUpperCase();
  return (
    <>
      <header className="topbar">
        <div className={me?.siteAdmin ? 'topbar-inner has-admin-nav' : 'topbar-inner'}>
          <Link to="/" className="brand">
            <Logo />
          </Link>
          <nav className="mainnav" aria-label={t('nav.main')}>
            <NavLink to="/" end>
              <NavIcon name="courses" />
              <span>{t('nav.courses')}</span>
            </NavLink>
            <NavLink to="/categories">
              <NavIcon name="categories" />
              <span>{t('nav.categories')}</span>
            </NavLink>
            <NavLink to="/calendar">
              <NavIcon name="calendar" />
              <span>{t('nav.calendar')}</span>
            </NavLink>
            <NavLink to="/plan">
              <NavIcon name="plan" />
              <span>{t('nav.plan')}</span>
            </NavLink>
            {me?.siteAdmin && (
              <NavLink to="/admin/users">
                <NavIcon name="users" />
                <span>{t('nav.users')}</span>
              </NavLink>
            )}
            {me?.siteAdmin && (
              <NavLink to="/admin/advisors">
                <NavIcon name="advisors" />
                <span>{t('nav.advisors')}</span>
              </NavLink>
            )}
          </nav>
          <div className="usermenu">
            <NotificationBell />
            <AppearanceButton />
            <Link to="/files" className="button quiet icon-only files-link" title={t('nav.files')} aria-label={t('nav.files')}>
              <NavIcon name="files" />
            </Link>
            <Link to="/profile" className="userlink" title={t('shell.profile')}>
              <span className="avatar" aria-hidden="true">
                {initials}
              </span>
              <span className="user" data-testid="current-user">
                {me.firstname} {me.lastname}
              </span>
            </Link>
            <button
              className="quiet small logout"
              onClick={async () => {
                // Straight to the login page: the next user should not land on this user's last page.
                navigate('/login', { replace: true });
                await logout();
              }}
            >
              <NavIcon name="logout" />
              <span className="logout-label">{t('shell.logout')}</span>
            </button>
          </div>
        </div>
      </header>
      <main className="page">
        <CourseLanguage />
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/" element={<Dashboard />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/courses/:shortname" element={<Course />} />
          <Route path="/courses/:shortname/assignments/new" element={<NewAssignment />} />
          <Route path="/courses/:shortname/activities/new" element={<NewActivity />} />
          <Route path="/activities/:id" element={<ActivityPage />} />
          <Route path="/activities/:id/edit" element={<EditActivity />} />
          <Route path="/discussions/:id" element={<Discussion />} />
          <Route path="/attempts/:id" element={<QuizAttempt />} />
          <Route path="/courses/:shortname/grades" element={<Grades />} />
          <Route path="/courses/:shortname/participants" element={<Participants />} />
          <Route path="/courses/:shortname/settings" element={<CourseSettings />} />
          <Route path="/admin/courses/new" element={<NewCourse />} />
          <Route path="/admin/users" element={<Users />} />
          <Route path="/admin/advisors" element={<AdvisorAssignments />} />
          <Route path="/admin/categories" element={<ManageCategories />} />
          <Route path="/courses/:shortname/gradebook" element={<Gradebook />} />
          <Route path="/courses/:shortname/completion" element={<CompletionReport />} />
          <Route path="/courses/:shortname/groups" element={<Groups />} />
          <Route path="/assignments/:id" element={<AssignmentPage />} />
          <Route path="/assignments/:id/submissions/:username" element={<SubmissionDetail />} />
          <Route path="/assignments/:id/edit" element={<EditAssignment />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/approvals" element={<Approvals />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/files" element={<PrivateFiles />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/appearance" element={<Appearance />} />
          <Route path="/theme-preview" element={<ThemePreview />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  );
}

function NotFound() {
  return (
    <section className="state">
      <EmptyShelfArt />
      <p className="not-found">{t('common.notFound')}</p>
    </section>
  );
}
