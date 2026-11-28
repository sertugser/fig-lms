import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../session';
import { ErrorBox } from '../ui';
import { Logo } from '../logo';

const HIGHLIGHTS = [
  ['Your courses at a glance', 'Everything you are enrolled in, one click away.'],
  ['Prerequisites checked for you', 'Enrol only where you meet the requirements, with a clear reason when you do not.'],
  ['A study plan that fits', 'A term-by-term plan built from your curriculum and your preferences.'],
];

/** REQ-IDN-01 and REQ-IDN-06: a wrong password and a locked account both get Moodle's "Invalid login". */
export default function Login() {
  const { login } = useSession();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err);
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <aside className="login-hero" aria-label="About Fig LMS">
        <div className="login-hero-brand">
          <Logo size={40} />
          <span>Fig LMS</span>
        </div>
        <div>
          <p className="login-hero-title">Learning, without the clutter.</p>
          <ul className="login-highlights">
            {HIGHLIGHTS.map(([title, text]) => (
              <li key={title}>
                <span className="check" aria-hidden="true">
                  ✓
                </span>
                <div>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="login-hero-foot">The same courses, users and grades as your Moodle site.</p>
      </aside>
      <section className="login-panel">
        <form className="login-form" onSubmit={submit}>
          <div className="login-mobile-brand">
            <Logo size={32} />
            <span>Fig LMS</span>
          </div>
          <h1>Log in</h1>
          <p className="muted">Welcome back. Log in to see your courses.</p>
          <ErrorBox error={error} />
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              autoFocus
              placeholder="e.g. student1"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button type="submit" className="block" disabled={busy} aria-busy={busy}>
            Log in
          </button>
        </form>
      </section>
    </main>
  );
}
