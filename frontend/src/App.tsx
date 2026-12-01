import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { SessionProvider, useSession } from './session';
import { ErrorBox } from './ui';
import { Logo } from './logo';
import { EmptyShelfArt, NavIcon } from './art';
import { AppearanceButton } from './components/appearance-sheet';
import { TOAST_REGION } from './components/toast';
import { ThemeProvider } from './theme/theme-context';
import Appearance from './pages/Appearance';
import ThemePreview from './pages/ThemePreview';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Categories from './pages/Categories';
import Course from './pages/Course';
import NewAssignment from './pages/NewAssignment';
import AssignmentPage from './pages/AssignmentPage';
import SubmissionDetail from './pages/SubmissionDetail';
import Grades from './pages/Grades';
import Plan from './pages/Plan';

export default function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <Shell />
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
        <span className="muted">Loading…</span>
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
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <Logo />
          </Link>
          <nav className="mainnav" aria-label="Main">
            <NavLink to="/" end>
              <NavIcon name="courses" />
              <span>My courses</span>
            </NavLink>
            <NavLink to="/categories">
              <NavIcon name="categories" />
              <span>Course categories</span>
            </NavLink>
            <NavLink to="/plan">
              <NavIcon name="plan" />
              <span>My study plan</span>
            </NavLink>
          </nav>
          <div className="usermenu">
            <AppearanceButton />
            <span className="avatar" aria-hidden="true">
              {initials}
            </span>
            <span className="user" data-testid="current-user">
              {me.firstname} {me.lastname}
            </span>
            <button
              className="quiet small"
              onClick={async () => {
                // Straight to the login page: the next user should not land on this user's last page.
                navigate('/login', { replace: true });
                await logout();
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="page">
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/" element={<Dashboard />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/courses/:shortname" element={<Course />} />
          <Route path="/courses/:shortname/assignments/new" element={<NewAssignment />} />
          <Route path="/courses/:shortname/grades" element={<Grades />} />
          <Route path="/assignments/:id" element={<AssignmentPage />} />
          <Route path="/assignments/:id/submissions/:username" element={<SubmissionDetail />} />
          <Route path="/plan" element={<Plan />} />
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
      <p className="not-found">Page not found.</p>
    </section>
  );
}
