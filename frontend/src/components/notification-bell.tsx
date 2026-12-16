import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, type AppNotification, type NotificationPage } from '../api';
import { ago, badgeText, notificationText } from '../notification-view';
import { t } from '../i18n';

/** How often the bell asks for the unread count while the page is open. */
const POLL_MS = 30_000;

/**
 * The bell in the top bar (REQ-NTF-01): the number of unread notifications, and a panel with the newest ones. Opening
 * one marks it read and goes where it leads, as Moodle's notification popover.
 */
export function NotificationBell() {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const refresh = useCallback(() => {
    api.get<{ unread: number }>('/api/notifications/unread-count').then((r) => setUnread(r.unread), () => undefined);
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(() => document.visibilityState === 'visible' && refresh(), POLL_MS);
    window.addEventListener('fig:notifications', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('fig:notifications', refresh);
    };
  }, [refresh]);

  // A change on another page (an assignment submitted, a grade saved) may have notified someone: count again.
  useEffect(() => {
    refresh();
    setOpen(false);
  }, [pathname, refresh]);

  useEffect(() => {
    if (!open) return;
    api.get<NotificationPage>('/api/notifications?limit=8').then(
      (page) => {
        setItems(page.notifications);
        setUnread(page.unread);
      },
      () => setItems([]),
    );
    const close = (e: MouseEvent) => {
      if (!panel.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  async function openItem(n: AppNotification) {
    if (!n.read) {
      await api.post(`/api/notifications/${n.id}/read`).catch(() => undefined);
      refresh();
    }
    setOpen(false);
    if (n.link) navigate(n.link);
  }

  async function readAll() {
    await api.post('/api/notifications/read-all').catch(() => undefined);
    setItems((list) => list?.map((n) => ({ ...n, read: true })) ?? null);
    setUnread(0);
  }

  const badge = badgeText(unread);
  return (
    <div className="bell">
      <button
        ref={button}
        type="button"
        className="quiet icon-only bell-button"
        aria-label={unread > 0 ? t('notification.bellUnread', { n: unread }) : t('notification.bell')}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        data-testid="notification-bell"
      >
        <BellIcon />
        {badge && (
          <span className="bell-badge" aria-hidden="true" data-testid="notification-count">
            {badge}
          </span>
        )}
      </button>
      {open && (
        <div ref={panel} id={id} className="bell-panel" role="dialog" aria-label={t('notification.title')}>
          <div className="bell-head">
            <b>{t('notification.title')}</b>
            {unread > 0 && (
              <button type="button" className="link" onClick={readAll}>
                {t('notification.readAll')}
              </button>
            )}
          </div>
          {items == null ? (
            <p className="muted">{t('common.loading')}</p>
          ) : items.length === 0 ? (
            <p className="muted bell-empty">{t('notification.empty')}</p>
          ) : (
            <ul className="bell-list">
              {items.map((n) => (
                <li key={n.id} className={n.read ? 'bell-item' : 'bell-item is-unread'}>
                  <button type="button" onClick={() => openItem(n)}>
                    <span className="bell-text">{notificationText(n)}</span>
                    <span className="muted small-print">{ago(n.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="bell-foot">
            <Link to="/notifications" onClick={() => setOpen(false)}>
              {t('notification.seeAll')}
            </Link>
            <Link to="/notifications#preferences" onClick={() => setOpen(false)}>
              {t('notification.preferences')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function BellIcon() {
  return (
    <svg className="icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M6 16V11a6 6 0 1 1 12 0v5l1.500 2h-15zM10 20.500a2 2 0 0 0 4 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
