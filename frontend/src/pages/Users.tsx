import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, type PasswordPolicy, type UserAccount } from '../api';
import { Badge } from '../components/badge';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { ErrorBox, Notice, useLoad } from '../ui';

/**
 * The accounts of the site, for the site administrator (REQ-IDN-01, REQ-IDN-07): add a user under the password policy,
 * suspend one so they can no longer log in, or let them in again. Moodle's "Browse list of users" and "Add a new user".
 */
export default function Users() {
  const { me } = useSession();
  const users = useLoad(() => (me?.siteAdmin ? api.get<UserAccount[]>('/api/identity/users') : Promise.resolve([])), [me?.siteAdmin]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  if (!me?.siteAdmin) return <p className="alert warn">{t('users.forbidden')}</p>;
  if (!users.data) return users.error ? <LoadFailed title={t('users.loadFailed')} error={users.error} /> : <p className="muted">{t('common.loading')}</p>;

  async function suspend(user: UserAccount, suspended: boolean) {
    setError(null);
    try {
      await api.put(`/api/identity/users/${encodeURIComponent(user.username)}/suspended`, { suspended });
      setNotice(t(suspended ? 'users.suspendedDone' : 'users.reactivatedDone', { user: user.username }));
      users.reload();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div className="admin-page">
      <header className="page-head">
        <h1>{t('users.title')}</h1>
        <Link className="button secondary" to="/admin/advisors">
          {t('users.advisors')}
        </Link>
      </header>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      <NewUser
        onCreated={(username) => {
          setNotice(t('users.created', { user: username }));
          users.reload();
        }}
      />
      <div className="scroll" role="region" aria-labelledby="users-list" tabIndex={0}>
        <h2 id="users-list" className="sr-only">
          {t('users.title')}
        </h2>
        <table data-testid="users" className="admin-table">
          <thead>
            <tr>
              <th scope="col">{t('users.username')}</th>
              <th scope="col">{t('users.name')}</th>
              <th scope="col">{t('users.email')}</th>
              <th scope="col">{t('users.status')}</th>
              <th scope="col" aria-label={t('users.status')} />
            </tr>
          </thead>
          <tbody>
            {users.data.map((u) => (
              <tr key={u.username} data-testid={`user-${u.username}`}>
                <th scope="row">{u.username}</th>
                <td>
                  {u.firstname} {u.lastname}
                </td>
                <td>{u.email}</td>
                <td>
                  {u.siteAdmin && <Badge tone="primary">{t('users.admin')}</Badge>}{' '}
                  <Badge tone={u.suspended ? 'danger' : 'success'}>{u.suspended ? t('users.suspended') : t('users.active')}</Badge>
                </td>
                <td>
                  {!u.siteAdmin && (
                    <button type="button" className="secondary small" onClick={() => suspend(u, !u.suspended)}>
                      {u.suspended ? t('users.reactivate') : t('users.suspend')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const EMPTY = { username: '', password: '', firstname: '', lastname: '', email: '' };

function NewUser({ onCreated }: { onCreated: (username: string) => void }) {
  const policy = useLoad(() => api.get<PasswordPolicy>('/api/identity/password-policy'), []);
  const [user, setUser] = useState(EMPTY);
  const [error, setError] = useState<unknown>(null);
  const field = (name: keyof typeof EMPTY) => ({
    value: user[name],
    onChange: (e: { target: { value: string } }) => setUser((u) => ({ ...u, [name]: e.target.value })),
  });

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/api/identity/users', user);
      setUser(EMPTY);
      onCreated(user.username);
    } catch (err) {
      setError(err);
    }
  }

  const p = policy.data;
  return (
    <form className="card admin-form" onSubmit={create} aria-labelledby="new-user-title">
      <h2 id="new-user-title">{t('users.add')}</h2>
      {p && (
        <p className="muted">
          {t('settings.policy', { length: p.minLength, digits: p.minDigits, lower: p.minLower, upper: p.minUpper, other: p.minNonAlphanumeric })}
        </p>
      )}
      <ErrorBox error={error} />
      <div className="admin-row">
        <label>
          {t('users.username')}
          <input {...field('username')} autoComplete="off" required />
        </label>
        <label>
          {t('users.password')}
          <input {...field('password')} type="password" autoComplete="new-password" required />
        </label>
        <label>
          {t('users.firstname')}
          <input {...field('firstname')} required />
        </label>
        <label>
          {t('users.lastname')}
          <input {...field('lastname')} required />
        </label>
        <label>
          {t('users.email')}
          <input {...field('email')} type="email" required />
        </label>
      </div>
      <button type="submit">{t('users.create')}</button>
    </form>
  );
}
