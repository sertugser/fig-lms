import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type AppNotification, type NotificationPage, type NotificationPreference } from '../api';
import { EmptyCalendarArt } from '../art';
import { Segmented } from '../components/segmented';
import { dateTime } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ago, notificationText } from '../notification-view';
import { ErrorBox, Notice, useLoad } from '../ui';

/** Tell the bell in the top bar to count again. */
const recount = () => window.dispatchEvent(new Event('fig:notifications'));

/**
 * The notification centre (REQ-NTF-01..03): every notification, newest first, read or unread, with paging; mark one
 * read or unread, mark all read, delete one or all read ones; and which types to receive.
 */
export default function Notifications() {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function load(before: number | null) {
    setLoadError(null);
    try {
      const page = await api.get<NotificationPage>(`/api/notifications?unread=${filter === 'unread'}&limit=20${before ? `&before=${before}` : ''}`);
      setItems((list) => (before ? [...list, ...page.notifications] : page.notifications));
      setNext(page.next);
      setUnread(page.unread);
      setLoaded(true);
    } catch (e) {
      setLoadError(e);
    }
  }

  useEffect(() => {
    load(null);
  }, [filter]);

  async function act(action: () => Promise<unknown>, done?: string) {
    setError(null);
    setNotice(null);
    try {
      await action();
      if (done) setNotice(done);
      await load(null);
      recount();
    } catch (e) {
      setError(e);
    }
  }

  if (!loaded) return loadError ? <LoadFailed title={t('notification.loadFailed')} error={loadError} /> : <p className="muted">{t('common.loading')}</p>;
  return (
    <div className="notifications-page">
      <header className="page-head">
        <div>
          <h1>{t('notification.title')}</h1>
          <p className="muted" data-testid="unread-total">
            {unread > 0 ? t('notification.unreadCount', { n: unread }) : t('notification.allRead')}
          </p>
        </div>
        <div className="actions">
          <button type="button" className="secondary" disabled={unread === 0} onClick={() => act(() => api.post('/api/notifications/read-all'), t('notification.allMarked'))}>
            {t('notification.readAll')}
          </button>
          <button type="button" className="quiet" onClick={() => act(() => api.delete('/api/notifications/read'), t('notification.readDeleted'))}>
            {t('notification.deleteRead')}
          </button>
        </div>
      </header>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      <Segmented
        legend={t('notification.show')}
        value={filter}
        options={[
          { value: 'all', label: t('notification.filterAll') },
          { value: 'unread', label: t('notification.filterUnread') },
        ]}
        onChange={setFilter}
      />
      {items.length === 0 ? (
        <section className="state">
          <EmptyCalendarArt />
          <p className="muted">{filter === 'unread' ? t('notification.noneUnread') : t('notification.empty')}</p>
        </section>
      ) : (
        <ul className="notification-list" data-testid="notification-list">
          {items.map((n) => (
            <li key={n.id} className={n.read ? 'notification' : 'notification is-unread'}>
              <span className="notification-dot" aria-hidden="true" />
              <div className="notification-words">
                {n.link ? (
                  <Link to={n.link} onClick={() => !n.read && api.post(`/api/notifications/${n.id}/read`).then(recount, () => undefined)}>
                    {notificationText(n)}
                  </Link>
                ) : (
                  <span>{notificationText(n)}</span>
                )}
                {typeof n.params.note === 'string' && n.params.note && <span className="notification-note">“{n.params.note}”</span>}
                <span className="muted small-print" title={dateTime(n.createdAt)}>
                  {ago(n.createdAt)}
                  {!n.read && <span className="sr-only"> · {t('notification.unread')}</span>}
                </span>
              </div>
              <div className="row-actions">
                <button type="button" className="quiet small" onClick={() => act(() => api.post(`/api/notifications/${n.id}/${n.read ? 'unread' : 'read'}`))}>
                  {n.read ? t('notification.markUnread') : t('notification.markRead')}
                </button>
                <button type="button" className="quiet small danger" aria-label={t('notification.deleteOne')} onClick={() => act(() => api.delete(`/api/notifications/${n.id}`))}>
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {next != null && (
        <button type="button" className="secondary" onClick={() => load(next)}>
          {t('notification.more')}
        </button>
      )}
      <Preferences />
    </div>
  );
}

/** Which types to receive (Moodle's notification preferences, with the popup processor only). */
function Preferences() {
  const prefs = useLoad(() => api.get<NotificationPreference[]>('/api/notifications/preferences'), []);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  if (!prefs.data) return prefs.error ? <ErrorBox error={prefs.error} /> : null;
  async function set(type: string, enabled: boolean) {
    setError(null);
    setSaved(false);
    try {
      await api.put('/api/notifications/preferences', { [type]: enabled });
      setSaved(true);
      prefs.reload();
    } catch (e) {
      setError(e);
    }
  }
  return (
    <section id="preferences" className="card notification-prefs" aria-labelledby="prefs-title">
      <h2 id="prefs-title">{t('notification.preferences')}</h2>
      <p className="muted">{t('notification.preferencesLead')}</p>
      {saved && <Notice>{t('notification.preferencesSaved')}</Notice>}
      <ErrorBox error={error} />
      <ul className="plain-list">
        {prefs.data.map((p) => (
          <li key={p.type}>
            <label className="inline">
              <input type="checkbox" checked={p.enabled} onChange={(e) => set(p.type, e.target.checked)} /> {t(`notification.type.${p.type}`)}
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
