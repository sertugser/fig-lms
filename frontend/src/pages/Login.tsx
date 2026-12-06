import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../session';
import { ErrorBox } from '../ui';
import { Logo } from '../logo';
import { DeviceStage } from '../components/device-stage';
import { t } from '../i18n';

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
      <section className="login-panel">
        <form className="login-form" onSubmit={submit}>
          <div className="login-brand">
            <Logo height={44} />
          </div>
          <h1>{t('login.title')}</h1>
          <p className="muted">{t('login.welcome')}</p>
          <ErrorBox error={error} />
          <label>
            {t('login.username')}
            <input
              name="username"
              autoComplete="username"
              autoFocus
              placeholder={t('login.usernameExample')}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>
          <label>
            {t('login.password')}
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
            {t('login.title')}
          </button>
          <p className="login-foot">{t('login.foot')}</p>
        </form>
      </section>
      <div className="login-side">
        <DeviceStage />
      </div>
    </main>
  );
}
