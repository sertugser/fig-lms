import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, type PasswordPolicy } from '../api';
import { AppearanceControls, LanguageControl } from '../components/appearance-controls';
import { t } from '../i18n';
import { ErrorBox, Notice, useLoad } from '../ui';

/** The user's settings: language and appearance (this browser), study plan preference and password (the account). */
export default function Settings() {
  return (
    <div className="settings-page">
      <div>
        <h1>{t('settings.title')}</h1>
        <p className="muted">{t('settings.lead')}</p>
      </div>
      <section className="card" aria-labelledby="settings-language">
        <h2 id="settings-language">{t('settings.language')}</h2>
        <p className="muted">{t('settings.languageHint')}</p>
        <LanguageControl />
      </section>
      <section className="card" aria-labelledby="settings-appearance">
        <h2 id="settings-appearance">{t('settings.appearance')}</h2>
        <AppearanceControls />
      </section>
      <PlanPreference />
      <PasswordChange />
    </div>
  );
}

/** The study plan settings live on the plan page (REQ-PLN-12); this card points there. */
function PlanPreference() {
  return (
    <section className="card" aria-labelledby="settings-plan">
      <h2 id="settings-plan">{t('settings.planTitle')}</h2>
      <p className="muted">{t('settings.planMoved')}</p>
      <Link to="/plan">{t('settings.planOpen')}</Link>
    </section>
  );
}

/** REQ-IDN-07: change one's own password; the backend checks the current one and the password policy. */
function PasswordChange() {
  const policy = useLoad(() => api.get<PasswordPolicy>('/api/identity/password-policy'), []);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [changed, setChanged] = useState(false);

  async function change(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setChanged(false);
    if (next !== repeat) {
      setError(new Error(t('settings.mismatch')));
      return;
    }
    try {
      await api.put('/api/identity/me/password', { currentPassword: current, newPassword: next });
      setCurrent('');
      setNext('');
      setRepeat('');
      setChanged(true);
    } catch (err) {
      setError(err);
    }
  }

  const p = policy.data;
  return (
    <form className="card" onSubmit={change} aria-labelledby="settings-password">
      <h2 id="settings-password">{t('settings.password')}</h2>
      {p && (
        <p className="muted">
          {t('settings.policy', {
            length: p.minLength,
            digits: p.minDigits,
            lower: p.minLower,
            upper: p.minUpper,
            other: p.minNonAlphanumeric,
          })}
        </p>
      )}
      {changed && <Notice>{t('settings.changed')}</Notice>}
      <ErrorBox error={error} />
      <label>
        {t('settings.current')}
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
      </label>
      <label>
        {t('settings.new')}
        <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
      </label>
      <label>
        {t('settings.repeat')}
        <input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required />
      </label>
      <button type="submit">{t('settings.change')}</button>
    </form>
  );
}
