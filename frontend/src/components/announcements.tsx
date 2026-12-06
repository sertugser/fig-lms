import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, type Announcement } from '../api';
import { courseColor } from '../course-view';
import { dateTime } from '../format';
import { t } from '../i18n';
import { ErrorBox, Notice, useLoad } from '../ui';

/** A course's announcements (REQ-CRS-11), newest first; staff with mod/forum:addnews also get the form to post one. */
/** The course's announcements; {@code limit} is the course setting "number of announcements" (0 hides them). */
export function CourseAnnouncements({ course, canPost, limit = 5 }: { course: string; canPost: boolean; limit?: number }) {
  const { data, error, reload } = useLoad(
    () => (limit > 0 ? api.get<Announcement[]>(`/api/course/courses/${encodeURIComponent(course)}/announcements?limit=${limit}`) : Promise.resolve([])),
    [course, limit],
  );
  const [posted, setPosted] = useState(false);
  if (limit === 0 && !canPost) return null;
  return (
    <section className="announcements" aria-labelledby="announcements-title">
      <h2 id="announcements-title">{t('announcements.title')}</h2>
      {posted && <Notice>{t('announcements.posted')}</Notice>}
      {canPost && (
        <NewAnnouncement
          course={course}
          onPosted={() => {
            setPosted(true);
            reload();
          }}
        />
      )}
      {error && <ErrorBox error={error} />}
      {data && data.length === 0 && <p className="muted">{t('announcements.none')}</p>}
      {data && data.length > 0 && <AnnouncementList items={data} showCourse={false} />}
    </section>
  );
}

export function AnnouncementList({ items, showCourse }: { items: Announcement[]; showCourse: boolean }) {
  return (
    <ul className="announcement-list">
      {items.map((a) => (
        <li key={a.id} className={showCourse ? `c${courseColor(a.course)}` : undefined}>
          <article className="announcement">
            <header>
              {showCourse && (
                <Link to={`/courses/${a.course}`} className="announcement-course">
                  {a.course}
                </Link>
              )}
              <h3>{a.subject}</h3>
              <p className="muted">
                <time dateTime={a.postedAt}>{t('announcements.byOn', { author: a.author, date: dateTime(a.postedAt) })}</time>
              </p>
            </header>
            <p className="announcement-text">{a.message}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}

function NewAnnouncement({ course, onPosted }: { course: string; onPosted: () => void }) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function post(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post(`/api/course/courses/${encodeURIComponent(course)}/announcements`, { subject, message });
      setSubject('');
      setMessage('');
      onPosted();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="card new-announcement">
      <summary>{t('announcements.new')}</summary>
      <form onSubmit={post}>
        <ErrorBox error={error} />
        <label>
          {t('announcements.subject')}
          <input name="subject" maxLength={255} value={subject} onChange={(e) => setSubject(e.target.value)} required />
        </label>
        <label>
          {t('announcements.message')}
          <textarea name="message" rows={4} maxLength={10000} value={message} onChange={(e) => setMessage(e.target.value)} required />
        </label>
        <button type="submit" disabled={busy} aria-busy={busy}>
          {t('announcements.post')}
        </button>
      </form>
    </details>
  );
}
