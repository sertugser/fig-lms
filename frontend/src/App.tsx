import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { SessionProvider, useSession } from './session';
import { ErrorBox } from './ui';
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
    <SessionProvider>
      <Shell />
    </SessionProvider>
  );
}

function Shell() {
  const { me, loading, startError, logout } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  if (loading) {
    return <p className="muted page">Loading…</p>;
  }
  if (!me && location.pathname !== '/login') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          Fig LMS
        </Link>
        {me && (
          <nav>
            <Link to="/">My courses</Link>
            <Link to="/categories">Course categories</Link>
            <Link to="/plan">My study plan</Link>
            <span className="user" data-testid="current-user">
              {me.firstname} {me.lastname}
            </span>
            <button
              className="link"
              onClick={async () => {
                // Straight to the login page: the next user should not land on this user's last page.
                navigate('/login', { replace: true });
                await logout();
              }}
            >
              Log out
            </button>
          </nav>
        )}
      </header>
      <main className="page">
        {!me && <ErrorBox error={startError} />}
        <Routes>
          <Route path="/login" element={me ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/" element={<Dashboard />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/courses/:shortname" element={<Course />} />
          <Route path="/courses/:shortname/assignments/new" element={<NewAssignment />} />
          <Route path="/courses/:shortname/grades" element={<Grades />} />
          <Route path="/assignments/:id" element={<AssignmentPage />} />
          <Route path="/assignments/:id/submissions/:username" element={<SubmissionDetail />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  );
}
