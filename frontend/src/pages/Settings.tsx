import { useState, type FormEvent } from 'react';
import { api, type PasswordPolicy, type PlanPreferences } from '../api';
import { AppearanceControls, LanguageControl } from '../components/appearance-controls';
import { t } from '../i18n';
import { useSession } from '../session';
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

/** REQ-PLN-06: the preferred credits per term, which the planner tries to keep to. */
function PlanPreference() {
  const { me } = useSession();
  const path = `/api/planning/students/${encodeURIComponent(me!.username)}/preferences`;
  const { data, error } = useLoad(() => api.get<PlanPreferences>(path), [path]);
  const [value, setValue] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  if (!data) return error ? <ErrorBox error={error} /> : null;
  const shown = value ?? (data.maxCreditsPerTerm === null ? '' : String(data.maxCreditsPerTerm));

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaveError(null);
    setSaved(false);
    try {
      await api.put(path, { maxCreditsPerTerm: shown === '' ? null : Number(shown) });
      setSaved(true);
    } catch (err) {
      setSaveError(err);
    }
  }

  return (
    <form className="card" onSubmit={save} aria-labelledby="settings-plan">
      <h2 id="settings-plan">{t('settings.planTitle')}</h2>
      <p className="muted">{t('settings.planHint')}</p>
      {saved && <Notice>{t('settings.planSaved')}</Notice>}
      <ErrorBox error={saveError} />
      <label>
        {t('settings.maxCredits')}
        <input
          type="number"
          min={1}
          max={60}
          placeholder={t('settings.noPreference')}
          value={shown}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <button type="submit">{t('common.save')}</button>
    </form>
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
