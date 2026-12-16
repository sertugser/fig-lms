import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type ActivityView, type ForumView, type QuizResultRow, type QuizView } from '../api';
import { completesOnView, gradeText, typeLabel } from '../activity-view';
import { ActivityIcon, CheckIcon } from '../art';
import { Badge } from '../components/badge';
import { QuizEditor } from '../components/quiz-editor';
import { PrivateFilePicker } from '../components/private-file-picker';
import { courseColor } from '../course-view';
import { bytes, dateTime, isSet } from '../format';
import { errorText, t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ErrorBox, Notice, useLoad } from '../ui';

/** One activity or resource (REQ-ACT-01..05): what it holds, and for teachers its tools. */
export default function ActivityPage() {
  const { id = '' } = useParams();
  const activity = useLoad(() => api.get<ActivityView>(`/api/activity/activities/${id}`), [id]);
  const a = activity.data;

  // Opening a page, file or URL counts as viewing it (completion rule "view").
  useEffect(() => {
    if (a && completesOnView(a.type) && !a.canManage) api.post(`/api/activity/activities/${a.id}/view`).catch(() => undefined);
  }, [a?.id]);

  if (!a) return activity.error ? <LoadFailed title={t('activity.loadFailed')} error={activity.error} /> : <p className="muted">{t('common.loading')}</p>;
  return (
    <div className={`c${courseColor(a.course)} activity-page`}>
      <p className="crumbs">
        <Link to={`/courses/${a.course}`}>{a.course}</Link> / {t(typeLabel(a.type))}
      </p>
      <header className="hero activity-hero">
        <ActivityIcon type={a.type} />
        <div>
          <p className="muted">{t(typeLabel(a.type))}</p>
          <h1>{a.name}</h1>
          <ActivityBadges activity={a} />
        </div>
        {a.canManage && <ManageTools activity={a} onChange={activity.reload} />}
      </header>
      {a.intro && <p className="activity-intro">{a.intro}</p>}
      {a.type === 'PAGE' && <article className="card page-content">{a.content}</article>}
      {a.type === 'URL' && <UrlBody activity={a} />}
      {a.type === 'RESOURCE' && <ResourceBody activity={a} onChange={activity.reload} />}
      {a.type === 'FORUM' && <ForumBody activity={a} />}
      {a.type === 'QUIZ' && <QuizBody activity={a} />}
      {isSet(a.timeModified) && <p className="muted small-print">{t('activity.modified', { date: dateTime(a.timeModified) })}</p>}
    </div>
  );
}

function ManageTools({ activity: a, onChange }: { activity: ActivityView; onChange: () => void }) {
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);
  async function toggle() {
    setError(null);
    try {
      await api.put(`/api/activity/activities/${a.id}`, { visible: !a.visible });
      onChange();
    } catch (e) {
      setError(e);
    }
  }
  async function remove() {
    if (!window.confirm(t('activity.confirmDelete', { name: a.name }))) return;
    setError(null);
    try {
      await api.delete(`/api/activity/activities/${a.id}`);
      navigate(`/courses/${a.course}`);
    } catch (e) {
      setError(e);
    }
  }
  return (
    <div className="actions">
      <ErrorBox error={error} />
      <Link className="button secondary" to={`/activities/${a.id}/edit`}>
        {t('activity.edit')}
      </Link>
      <button type="button" className="secondary" onClick={toggle}>
        {a.visible ? t('activity.hide') : t('activity.show')}
      </button>
      <button type="button" className="quiet danger" onClick={remove}>
        {t('activity.delete')}
      </button>
    </div>
  );
}

function UrlBody({ activity: a }: { activity: ActivityView }) {
  return (
    <section className="card url-card">
      <p>{t('activity.urlLead')}</p>
      <a className="button" href={a.url ?? '#'} target="_blank" rel="noopener noreferrer" data-testid="open-url">
        {t('activity.openUrl')}
      </a>
      <p className="muted url-text">{a.url}</p>
    </section>
  );
}

function ResourceBody({ activity: a, onChange }: { activity: ActivityView; onChange: () => void }) {
  const [error, setError] = useState<unknown>(null);
  async function remove(fileId: number) {
    setError(null);
    try {
      await api.delete(`/api/activity/activities/${a.id}/files/${fileId}`);
      onChange();
    } catch (e) {
      setError(e);
    }
  }
  return (
    <section className="card" aria-labelledby="resource-files">
      <h2 id="resource-files">{t('activity.files')}</h2>
      <ErrorBox error={error} />
      {a.files.length === 0 ? (
        <p className="muted">{t('activity.noFiles')}</p>
      ) : (
        <ul className="file-list" data-testid="resource-file-list">
          {a.files.map((f) => (
            <li key={f.id}>
              <a href={f.url} download>
                {f.filename}
              </a>
              <span className="muted">{bytes(f.size)}</span>
              {a.canManage && (
                <button type="button" className="quiet small danger" onClick={() => remove(f.id)}>
                  {t('activity.removeFile')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {a.canManage && <ResourceUpload activity={a} onChange={onChange} />}
    </section>
  );
}

/** Editors add files to the resource: from the computer, or from their private files. */
function ResourceUpload({ activity: a, onChange }: { activity: ActivityView; onChange: () => void }) {
  const [error, setError] = useState<unknown>(null);
  const [added, setAdded] = useState(false);
  async function upload(files: File[]) {
    if (files.length === 0) return;
    setError(null);
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    try {
      await api.post(`/api/activity/activities/${a.id}/files`, form);
      setAdded(true);
      onChange();
    } catch (e) {
      setError(e);
    }
  }
  return (
    <div className="resource-upload">
      {added && <Notice>{t('activity.filesAdded')}</Notice>}
      <ErrorBox error={error} />
      <div className="actions">
        <label className="button secondary file-button">
          {t('activity.uploadFiles')}
          <input type="file" multiple className="sr-only" onChange={(e) => upload(Array.from(e.target.files ?? []))} />
        </label>
        <PrivateFilePicker
          activityId={a.id}
          onAdded={() => {
            setAdded(true);
            onChange();
          }}
        />
      </div>
    </div>
  );
}

// ---- forum

function ForumBody({ activity: a }: { activity: ActivityView }) {
  const forum = useLoad(() => api.get<ForumView>(`/api/activity/activities/${a.id}/discussions`), [a.id]);
  const navigate = useNavigate();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<unknown>(null);

  async function start(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const d = await api.post<{ id: number }>(`/api/activity/activities/${a.id}/discussions`, { subject, message });
      navigate(`/discussions/${d.id}`);
    } catch (err) {
      setError(err);
    }
  }

  if (!forum.data) return forum.error ? <ErrorBox error={forum.error} /> : <p className="muted">{t('common.loading')}</p>;
  return (
    <section aria-labelledby="forum-discussions" className="forum">
      {forum.data.canStart && (
        <details className="card new-discussion">
          <summary>{t('forum.addDiscussion')}</summary>
          <form onSubmit={start} className="admin-form">
            <ErrorBox error={error} />
            <label>
              {t('forum.subject')}
              <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={255} required />
            </label>
            <label>
              {t('forum.message')}
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} maxLength={10000} required />
            </label>
            <button type="submit">{t('forum.post')}</button>
          </form>
        </details>
      )}
      <h2 id="forum-discussions">{t('forum.discussions')}</h2>
      {forum.data.discussions.length === 0 ? (
        <p className="muted">{t('forum.none')}</p>
      ) : (
        <table className="admin-table" data-testid="discussions">
          <thead>
            <tr>
              <th scope="col">{t('forum.discussion')}</th>
              <th scope="col">{t('forum.startedBy')}</th>
              <th scope="col">{t('forum.replies')}</th>
              <th scope="col">{t('forum.lastPost')}</th>
            </tr>
          </thead>
          <tbody>
            {forum.data.discussions.map((d) => (
              <tr key={d.id}>
                <th scope="row">
                  <Link to={`/discussions/${d.id}`}>{d.subject}</Link>
                </th>
                <td>{d.authorName}</td>
                <td>{d.replies}</td>
                <td className="muted">{dateTime(d.lastPost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ---- quiz

function QuizBody({ activity: a }: { activity: ActivityView }) {
  const quiz = useLoad(() => api.get<QuizView>(`/api/activity/activities/${a.id}/quiz`), [a.id]);
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  async function start() {
    setError(null);
    try {
      const attempt = await api.post<{ id: number }>(`/api/activity/activities/${a.id}/attempts`);
      navigate(`/attempts/${attempt.id}`);
    } catch (e) {
      setError(e);
    }
  }

  if (!quiz.data) return quiz.error ? <ErrorBox error={quiz.error} /> : <p className="muted">{t('common.loading')}</p>;
  const q = quiz.data;
  return (
    <>
      <QuizInfo quiz={q} error={error} onStart={start} onContinue={(id) => navigate(`/attempts/${id}`)} />

      {q.attempts.length > 0 && <MyAttempts quiz={q} />}

      {q.canManage && q.questions && (
        <section aria-labelledby="quiz-questions" className="card">
          <h2 id="quiz-questions">{t('quizEdit.title')}</h2>
          {saved && <Notice>{t('quizEdit.saved')}</Notice>}
          {q.hasAttempts ? (
            <>
              <p className="alert warn">{t('quizEdit.locked')}</p>
              <ol className="question-preview">
                {q.questions.map((question) => (
                  <li key={question.id}>
                    {question.text} <span className="muted">({t('quiz.points', { n: gradeText(question.points) })})</span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <QuizEditor
              quizId={a.id}
              questions={q.questions}
              onSaved={() => {
                setSaved(true);
                quiz.reload();
              }}
            />
          )}
        </section>
      )}

      {q.canViewReports && <QuizResults quizId={a.id} gradeMax={q.gradeMax} />}
    </>
  );
}

function QuizResults({ quizId, gradeMax }: { quizId: number; gradeMax: number | null }) {
  const results = useLoad(() => api.get<QuizResultRow[]>(`/api/activity/activities/${quizId}/results`), [quizId]);
  if (!results.data) return results.error ? <ErrorBox error={results.error} /> : null;
  return (
    <section aria-labelledby="quiz-results">
      <h2 id="quiz-results">{t('quiz.results')}</h2>
      <div className="scroll" role="region" aria-labelledby="quiz-results" tabIndex={0}>
        <table className="admin-table" data-testid="quiz-results">
          <thead>
            <tr>
              <th scope="col">{t('common.student')}</th>
              <th scope="col">{t('quiz.attempts')}</th>
              <th scope="col">{t('common.grade')}</th>
              <th scope="col">{t('quiz.lastFinished')}</th>
            </tr>
          </thead>
          <tbody>
            {results.data.map((r) => (
              <tr key={r.username}>
                <th scope="row">
                  {r.fullName} <span className="muted">{r.username}</span>
                </th>
                <td>
                  {r.attemptList.length === 0
                    ? '0'
                    : r.attemptList.map((at, i) => (
                        <span key={at.id}>
                          {i > 0 && ', '}
                          <Link to={`/attempts/${at.id}`}>{at.state === 'FINISHED' ? gradeText(at.grade) : t('quiz.inProgress')}</Link>
                        </span>
                      ))}
                </td>
                <td>{r.quizGrade == null ? '–' : `${gradeText(r.quizGrade)} / ${gradeText(gradeMax)}`}</td>
                <td className="muted">{r.lastFinished ? dateTime(r.lastFinished) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Why the quiz cannot be started, in the interface language (the error texts of the codes). */
function refusalText(code: string): string {
  return errorText(code) ?? code;
}

function ActivityBadges({ activity: a }: { activity: ActivityView }) {
  return (
    <div className="activity-badges">
      {!a.visible && <Badge tone="warning">{t('activity.hiddenBadge')}</Badge>}
      {a.completion !== 'NONE' && (
        <Badge tone={a.done ? 'success' : 'neutral'} testId="completion-badge">
          {a.done ? (
            <>
              <CheckIcon /> {t('activity.done')}
            </>
          ) : (
            t(`completionTodo.${a.completion}`)
          )}
        </Badge>
      )}
    </div>
  );
}

function QuizInfo({ quiz: q, error, onStart, onContinue }: { quiz: QuizView; error: unknown; onStart: () => void; onContinue: (id: number) => void }) {
  const refusal = q.refusal && q.refusal !== 'NO_ATTEMPT_PERMISSION' ? refusalText(q.refusal) : null;
  return (
    <section className="card quiz-info" aria-labelledby="quiz-info">
      <h2 id="quiz-info" className="sr-only">
        {t('quiz.info')}
      </h2>
      <dl className="facts">
        <div>
          <dt>{t('quiz.opens')}</dt>
          <dd>{isSet(q.openAt) ? dateTime(q.openAt) : t('quiz.always')}</dd>
        </div>
        <div>
          <dt>{t('quiz.closes')}</dt>
          <dd>{isSet(q.closeAt) ? dateTime(q.closeAt) : t('quiz.never')}</dd>
        </div>
        <div>
          <dt>{t('quiz.timeLimit')}</dt>
          <dd>{q.timeLimitMinutes ? t('quiz.minutes', { n: q.timeLimitMinutes }) : t('quiz.noLimit')}</dd>
        </div>
        <div>
          <dt>{t('quiz.attemptsAllowed')}</dt>
          <dd>{q.attemptsAllowed ? q.attemptsAllowed : t('activityForm.unlimited')}</dd>
        </div>
        <div>
          <dt>{t('quiz.questions')}</dt>
          <dd>{t('quiz.questionCount', { n: q.questionCount, points: gradeText(q.totalPoints) })}</dd>
        </div>
        <div>
          <dt>{t('activityForm.gradingMethod')}</dt>
          <dd>{q.gradingMethod ? t(`gradingMethod.${q.gradingMethod}`) : '–'}</dd>
        </div>
      </dl>
      {q.attempts.length > 0 && (
        <p className="quiz-grade" data-testid="quiz-grade">
          {t('quiz.yourGrade', { grade: gradeText(q.quizGrade), max: gradeText(q.gradeMax) })}
        </p>
      )}
      <ErrorBox error={error} />
      {q.openAttemptId != null ? (
        <button type="button" onClick={() => onContinue(q.openAttemptId!)}>
          {t('quiz.continue')}
        </button>
      ) : q.canAttempt ? (
        <button type="button" onClick={onStart} data-testid="start-attempt">
          {q.attempts.length === 0 ? t('quiz.start') : t('quiz.again')}
        </button>
      ) : (
        refusal && <p className="alert warn">{refusal}</p>
      )}
    </section>
  );
}

function MyAttempts({ quiz: q }: { quiz: QuizView }) {
  return (
    <section aria-labelledby="my-attempts">
      <h2 id="my-attempts">{t('quiz.yourAttempts')}</h2>
      <table className="admin-table">
        <thead>
          <tr>
            <th scope="col">{t('quiz.attempt')}</th>
            <th scope="col">{t('common.status')}</th>
            <th scope="col">{t('common.grade')}</th>
            <th scope="col" aria-label={t('quiz.review')} />
          </tr>
        </thead>
        <tbody>
          {q.attempts.map((at) => (
            <tr key={at.id}>
              <th scope="row">{at.attemptNumber}</th>
              <td>
                {at.state === 'FINISHED' ? t('quiz.finishedOn', { date: dateTime(at.finishedAt) }) : t('quiz.inProgress')}
                {at.autoFinished && ` · ${t('quiz.autoFinished')}`}
              </td>
              <td>{at.state === 'FINISHED' ? `${gradeText(at.grade)} / ${gradeText(q.gradeMax)}` : '–'}</td>
              <td>
                <Link to={`/attempts/${at.id}`}>{at.state === 'FINISHED' ? t('quiz.review') : t('quiz.continue')}</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
