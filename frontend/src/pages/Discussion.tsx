import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type DiscussionView, type ForumPost } from '../api';
import { postTree, type PostNode } from '../activity-view';
import { courseColor } from '../course-view';
import { dateTime } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ErrorBox, useLoad } from '../ui';

/** A forum discussion (REQ-ACT-03) with its replies nested under the posts they answer, as Moodle's nested view. */
export default function Discussion() {
  const { id = '' } = useParams();
  const loaded = useLoad(() => api.get<DiscussionView>(`/api/activity/discussions/${id}`), [id]);
  const [data, setData] = useState<DiscussionView | null>(null);
  const d = data && String(data.id) === id ? data : loaded.data;

  if (!d) return loaded.error ? <LoadFailed title={t('forum.loadFailed')} error={loaded.error} /> : <p className="muted">{t('common.loading')}</p>;
  const root = postTree(d);
  return (
    <div className={`c${courseColor(d.course)} discussion-page`}>
      <p className="crumbs">
        <Link to={`/courses/${d.course}`}>{d.course}</Link> / <Link to={`/activities/${d.forumId}`}>{d.forumName}</Link>
      </p>
      <h1>{d.subject}</h1>
      {root && (
        <ul className="post-tree">
          <PostItem node={root} discussion={d} onChange={setData} depth={0} />
        </ul>
      )}
    </div>
  );
}

function PostItem({ node, discussion, onChange, depth }: { node: PostNode; discussion: DiscussionView; onChange: (d: DiscussionView) => void; depth: number }) {
  const p = node.post;
  const navigate = useNavigate();
  const [mode, setMode] = useState<'view' | 'reply' | 'edit'>('view');
  const [text, setText] = useState('');
  const [error, setError] = useState<unknown>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const next =
        mode === 'reply'
          ? await api.post<DiscussionView>(`/api/activity/discussions/${discussion.id}/posts`, { parentId: p.id, message: text })
          : await api.put<DiscussionView>(`/api/activity/posts/${p.id}`, { message: text });
      setMode('view');
      setText('');
      onChange(next);
    } catch (err) {
      setError(err);
    }
  }

  async function remove(post: ForumPost) {
    if (!window.confirm(post.parentId == null ? t('forum.confirmDeleteDiscussion') : t('forum.confirmDelete'))) return;
    setError(null);
    try {
      const result = await api.delete<{ discussionDeleted: boolean }>(`/api/activity/posts/${post.id}`);
      if (result.discussionDeleted) navigate(`/activities/${discussion.forumId}`);
      else onChange(await api.get<DiscussionView>(`/api/activity/discussions/${discussion.id}`));
    } catch (err) {
      setError(err);
    }
  }

  return (
    <li className={depth === 0 ? 'post is-first' : 'post'} data-testid={`post-${p.id}`}>
      <article className="card post-card">
        <header className="post-head">
          <span className="avatar" aria-hidden="true">
            {p.authorName
              .split(' ')
              .map((w) => w.charAt(0))
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <div>
            <b>{p.authorName}</b>
            <span className="muted">
              {' '}
              · {dateTime(p.timeCreated)}
              {p.timeModified !== p.timeCreated && ` · ${t('forum.edited')}`}
            </span>
          </div>
        </header>
        <p className="post-message">{p.message}</p>
        <ErrorBox error={error} />
        {mode === 'view' ? (
          <div className="post-actions">
            {discussion.canReply && (
              <button type="button" className="quiet small" onClick={() => setMode('reply')}>
                {t('forum.reply')}
              </button>
            )}
            {p.canEdit && (
              <button
                type="button"
                className="quiet small"
                onClick={() => {
                  setText(p.message);
                  setMode('edit');
                }}
              >
                {t('forum.edit')}
              </button>
            )}
            {p.canDelete && (
              <button type="button" className="quiet small danger" onClick={() => remove(p)}>
                {t('forum.delete')}
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={send} className="reply-form">
            <label>
              {mode === 'reply' ? t('forum.yourReply') : t('forum.message')}
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={10000} required autoFocus />
            </label>
            <div className="actions">
              <button type="submit" className="small">
                {mode === 'reply' ? t('forum.postReply') : t('forum.saveChanges')}
              </button>
              <button type="button" className="secondary small" onClick={() => setMode('view')}>
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}
      </article>
      {node.replies.length > 0 && (
        <ul className="post-tree">
          {node.replies.map((r) => (
            <PostItem key={r.post.id} node={r} discussion={discussion} onChange={onChange} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}
