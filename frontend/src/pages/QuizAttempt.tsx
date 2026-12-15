import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, type AttemptQuestion, type AttemptView } from '../api';
import { choiceLabelKey, clock, gradeText } from '../activity-view';
import { Badge } from '../components/badge';
import { courseColor } from '../course-view';
import { dateTime } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ErrorBox, useLoad } from '../ui';

type Answer = { choiceId: number | null; text: string };

/**
 * A quiz attempt (REQ-ACT-02). While it is open: the questions, each answer saved as it is given, a countdown when
 * the quiz has a time limit, and "Submit all and finish". Once finished: the review with the marks and right answers.
 */
export default function QuizAttempt() {
  const { id = '' } = useParams();
  const attempt = useLoad(() => api.get<AttemptView>(`/api/activity/attempts/${id}`), [id]);
  const [current, setCurrent] = useState<AttemptView | null>(null);
  useEffect(() => setCurrent(attempt.data), [attempt.data]);

  if (!current) return attempt.error ? <LoadFailed title={t('quiz.attemptLoadFailed')} error={attempt.error} /> : <p className="muted">{t('common.loading')}</p>;
  return (
    <div className={`c${courseColor(current.course)} attempt-page`}>
      <p className="crumbs">
        <Link to={`/courses/${current.course}`}>{current.course}</Link> / <Link to={`/activities/${current.quizId}`}>{current.quizName}</Link> /{' '}
        {t('quiz.attemptN', { n: current.attemptNumber })}
      </p>
      {current.state === 'IN_PROGRESS' ? <OpenAttempt attempt={current} onFinished={setCurrent} /> : <Review attempt={current} />}
    </div>
  );
}

function OpenAttempt({ attempt, onFinished }: { attempt: AttemptView; onFinished: (a: AttemptView) => void }) {
  const [answers, setAnswers] = useState<Record<number, Answer>>(() =>
    Object.fromEntries(attempt.questions.map((q) => [q.id, { choiceId: q.choiceId, text: q.textAnswer ?? '' }])),
  );
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<unknown>(null);
  const [left, setLeft] = useState(attempt.secondsLeft);
  const [confirming, setConfirming] = useState(false);
  const deadline = useRef(attempt.secondsLeft == null ? null : Date.now() + attempt.secondsLeft * 1000);
  const timers = useRef<Record<number, number>>({});

  // The countdown; at zero the server finishes the attempt with the saved answers, so load the review.
  useEffect(() => {
    if (deadline.current == null) return;
    const tick = window.setInterval(() => {
      const seconds = Math.round((deadline.current! - Date.now()) / 1000);
      setLeft(seconds);
      if (seconds <= 0) {
        window.clearInterval(tick);
        api.get<AttemptView>(`/api/activity/attempts/${attempt.id}`).then(onFinished, setError);
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [attempt.id]);

  function save(questionId: number, answer: Answer, delay: number) {
    window.clearTimeout(timers.current[questionId]);
    timers.current[questionId] = window.setTimeout(async () => {
      setSaved('saving');
      try {
        await api.put(`/api/activity/attempts/${attempt.id}/answers`, {
          answers: [{ questionId, choiceId: answer.choiceId, text: answer.text }],
        });
        setSaved('saved');
      } catch (e) {
        if (e instanceof ApiError && e.code === 'ATTEMPT_OVERDUE') {
          api.get<AttemptView>(`/api/activity/attempts/${attempt.id}`).then(onFinished, setError);
          return;
        }
        setSaved('idle');
        setError(e);
      }
    }, delay);
  }

  function answer(q: AttemptQuestion, value: Answer) {
    setAnswers((a) => ({ ...a, [q.id]: value }));
    save(q.id, value, q.type === 'SHORTANSWER' ? 600 : 0);
  }

  async function finish() {
    setError(null);
    Object.values(timers.current).forEach((h) => window.clearTimeout(h));
    try {
      const done = await api.post<AttemptView>(`/api/activity/attempts/${attempt.id}/finish`, {
        answers: attempt.questions.map((q) => ({ questionId: q.id, choiceId: answers[q.id]?.choiceId ?? null, text: answers[q.id]?.text ?? '' })),
      });
      onFinished(done);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ATTEMPT_OVERDUE') {
        api.get<AttemptView>(`/api/activity/attempts/${attempt.id}`).then(onFinished, setError);
        return;
      }
      setError(e);
    }
  }

  const unanswered = attempt.questions.filter((q) => {
    const a = answers[q.id];
    return !a || (q.type === 'SHORTANSWER' ? !a.text.trim() : a.choiceId == null);
  }).length;

  return (
    <>
      <header className="hero attempt-hero">
        <div>
          <h1>{attempt.quizName}</h1>
          <p className="muted">{t('quiz.attemptN', { n: attempt.attemptNumber })}</p>
        </div>
        <div className="attempt-status" aria-live="polite">
          {left != null && (
            <p className={left < 60 ? 'timer is-low' : 'timer'} data-testid="timer">
              {t('quiz.timeLeft', { time: clock(left) })}
            </p>
          )}
          <p className="muted small-print">{saved === 'saving' ? t('quiz.saving') : saved === 'saved' ? t('quiz.saved') : t('quiz.autosave')}</p>
        </div>
      </header>
      <ErrorBox error={error} />
      <ol className="attempt-questions">
        {attempt.questions.map((q, i) => (
          <li key={q.id} className="card question" data-testid={`question-${i + 1}`}>
            <p className="question-meta">
              <b>{t('quizEdit.number', { n: i + 1 })}</b> <span className="muted">{t('quiz.points', { n: gradeText(q.points) })}</span>
            </p>
            <p className="question-text">{q.text}</p>
            {q.type === 'SHORTANSWER' ? (
              <label>
                {t('quiz.yourAnswer')}
                <input value={answers[q.id]?.text ?? ''} maxLength={1000} onChange={(e) => answer(q, { choiceId: null, text: e.target.value })} />
              </label>
            ) : (
              <fieldset className="choice-list">
                <legend className="sr-only">{t('quiz.chooseOne')}</legend>
                {q.choices.map((c) => {
                  const key = choiceLabelKey(q.type, c.text);
                  return (
                    <label key={c.id} className="inline choice">
                      <input type="radio" name={`q-${q.id}`} checked={answers[q.id]?.choiceId === c.id} onChange={() => answer(q, { choiceId: c.id, text: '' })} />{' '}
                      {key ? t(key) : c.text}
                    </label>
                  );
                })}
              </fieldset>
            )}
          </li>
        ))}
      </ol>
      <section className="card attempt-finish">
        {!confirming ? (
          <button type="button" onClick={() => setConfirming(true)} data-testid="finish-attempt">
            {t('quiz.finish')}
          </button>
        ) : (
          <>
            <p>{unanswered > 0 ? t('quiz.confirmUnanswered', { n: unanswered }) : t('quiz.confirmFinish')}</p>
            <div className="actions">
              <button type="button" onClick={finish} data-testid="confirm-finish">
                {t('quiz.submitAll')}
              </button>
              <button type="button" className="secondary" onClick={() => setConfirming(false)}>
                {t('quiz.backToAttempt')}
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}

function Review({ attempt }: { attempt: AttemptView }) {
  return (
    <>
      <header className="hero attempt-hero">
        <div>
          <h1>{attempt.quizName}</h1>
          <p className="muted">
            {t('quiz.attemptN', { n: attempt.attemptNumber })} · {attempt.studentName}
          </p>
        </div>
        <p className="attempt-score" data-testid="attempt-grade">
          <b>
            {gradeText(attempt.grade)} / {gradeText(attempt.gradeMax)}
          </b>
          <span className="muted">{t('quiz.pointsOf', { points: gradeText(attempt.points), total: gradeText(attempt.totalPoints) })}</span>
        </p>
      </header>
      <dl className="facts compact">
        <div>
          <dt>{t('quiz.startedOn')}</dt>
          <dd>{dateTime(attempt.startedAt)}</dd>
        </div>
        <div>
          <dt>{t('quiz.completedOn')}</dt>
          <dd>{dateTime(attempt.finishedAt)}</dd>
        </div>
      </dl>
      {attempt.autoFinished && <p className="alert warn">{t('quiz.autoFinishedLong')}</p>}
      <ol className="attempt-questions">
        {attempt.questions.map((q, i) => {
          const chosen = q.choices.find((c) => c.id === q.choiceId);
          const label = (text: string) => {
            const key = choiceLabelKey(q.type, text);
            return key ? t(key) : text;
          };
          return (
            <li key={q.id} className={q.right ? 'card question is-right' : 'card question is-wrong'}>
              <p className="question-meta">
                <b>{t('quizEdit.number', { n: i + 1 })}</b>{' '}
                <Badge tone={q.right ? 'success' : 'danger'}>{q.right ? t('quiz.right') : t('quiz.wrong')}</Badge>{' '}
                <span className="muted">{t('quiz.earned', { earned: gradeText(q.earned), points: gradeText(q.points) })}</span>
              </p>
              <p className="question-text">{q.text}</p>
              <p>
                {t('quiz.yourAnswer')}:{' '}
                <b>{q.type === 'SHORTANSWER' ? q.textAnswer || t('quiz.noAnswer') : chosen ? label(chosen.text) : t('quiz.noAnswer')}</b>
              </p>
              {!q.right && q.rightAnswers && q.rightAnswers.length > 0 && (
                <p className="muted">{t('quiz.rightAnswer', { answer: q.rightAnswers.map(label).join(' / ') })}</p>
              )}
            </li>
          );
        })}
      </ol>
      <p>
        <Link className="button secondary" to={`/activities/${attempt.quizId}`}>
          {t('quiz.backToQuiz')}
        </Link>
      </p>
    </>
  );
}
