import { useState } from 'react';
import { api, type QuestionType, type QuizQuestion } from '../api';
import { draftsOf, newQuestion, questionProblem, questionsBody, type DraftQuestion } from '../activity-view';
import { t } from '../i18n';
import { ErrorBox } from '../ui';

/**
 * The questions of a quiz (REQ-ACT-02): multiple choice with one right answer, true/false, and short answer with the
 * accepted answers. Saved together; Moodle locks them once the quiz has been attempted.
 */
export function QuizEditor({ quizId, questions, onSaved }: { quizId: number; questions: QuizQuestion[]; onSaved: () => void }) {
  const [drafts, setDrafts] = useState<DraftQuestion[]>(() => draftsOf(questions));
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);

  const change = (key: string, update: (d: DraftQuestion) => DraftQuestion) =>
    setDrafts((list) => list.map((d) => (d.key === key ? update(d) : d)));
  const move = (index: number, by: number) =>
    setDrafts((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(index + by, 0, item);
      return next;
    });

  async function save() {
    setChecked(true);
    setError(null);
    if (drafts.some((d) => questionProblem(d))) return;
    setBusy(true);
    try {
      await api.put(`/api/activity/activities/${quizId}/questions`, questionsBody(drafts));
      onSaved();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="quiz-editor" data-testid="quiz-editor">
      <ErrorBox error={error} />
      {drafts.length === 0 && <p className="muted">{t('quizEdit.empty')}</p>}
      <ol className="question-list">
        {drafts.map((d, i) => {
          const problem = checked ? questionProblem(d) : null;
          return (
            <li key={d.key} className={problem ? 'question-card has-problem' : 'question-card'}>
              <div className="question-head">
                <b>{t('quizEdit.number', { n: i + 1 })}</b>
                <span className="muted">{t(`questionType.${d.type}`)}</span>
                <span className="question-tools">
                  <button type="button" className="quiet small" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('quizEdit.up')}>
                    ↑
                  </button>
                  <button
                    type="button"
                    className="quiet small"
                    disabled={i === drafts.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={t('quizEdit.down')}
                  >
                    ↓
                  </button>
                  <button type="button" className="quiet small danger" onClick={() => setDrafts((l) => l.filter((x) => x.key !== d.key))}>
                    {t('quizEdit.remove')}
                  </button>
                </span>
              </div>
              <label>
                {t('quizEdit.text')}
                <textarea rows={2} value={d.text} onChange={(e) => change(d.key, (x) => ({ ...x, text: e.target.value }))} />
              </label>
              <label className="points-field">
                {t('quizEdit.points')}
                <input type="number" min={0.1} max={100} step="any" value={d.points} onChange={(e) => change(d.key, (x) => ({ ...x, points: e.target.value }))} />
              </label>
              {d.type === 'TRUEFALSE' && (
                <fieldset className="choice-list">
                  <legend>{t('quizEdit.statementIs')}</legend>
                  <label className="inline">
                    <input type="radio" checked={d.answerTrue} onChange={() => change(d.key, (x) => ({ ...x, answerTrue: true }))} /> {t('quiz.true')}
                  </label>
                  <label className="inline">
                    <input type="radio" checked={!d.answerTrue} onChange={() => change(d.key, (x) => ({ ...x, answerTrue: false }))} /> {t('quiz.false')}
                  </label>
                </fieldset>
              )}
              {d.type !== 'TRUEFALSE' && (
                <fieldset className="choice-list">
                  <legend>{d.type === 'MULTICHOICE' ? t('quizEdit.choices') : t('quizEdit.accepted')}</legend>
                  {d.choices.map((c, ci) => (
                    <div key={ci} className="choice-row">
                      {d.type === 'MULTICHOICE' && (
                        <input
                          type="radio"
                          name={`right-${d.key}`}
                          checked={c.correct}
                          aria-label={t('quizEdit.markRight', { n: ci + 1 })}
                          onChange={() => change(d.key, (x) => ({ ...x, choices: x.choices.map((y, yi) => ({ ...y, correct: yi === ci })) }))}
                        />
                      )}
                      <input
                        value={c.text}
                        aria-label={t('quizEdit.choiceN', { n: ci + 1 })}
                        onChange={(e) =>
                          change(d.key, (x) => ({ ...x, choices: x.choices.map((y, yi) => (yi === ci ? { ...y, text: e.target.value } : y)) }))
                        }
                      />
                      <button
                        type="button"
                        className="quiet small"
                        aria-label={t('quizEdit.removeChoice', { n: ci + 1 })}
                        onClick={() => change(d.key, (x) => ({ ...x, choices: x.choices.filter((_, yi) => yi !== ci) }))}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {d.choices.length < 10 && (
                    <button
                      type="button"
                      className="quiet small"
                      onClick={() => change(d.key, (x) => ({ ...x, choices: [...x.choices, { text: '', correct: x.type === 'SHORTANSWER' }] }))}
                    >
                      {d.type === 'MULTICHOICE' ? t('quizEdit.addChoice') : t('quizEdit.addAccepted')}
                    </button>
                  )}
                  {d.type === 'MULTICHOICE' && <p className="muted small-print">{t('quizEdit.rightHint')}</p>}
                  {d.type === 'SHORTANSWER' && <p className="muted small-print">{t('quizEdit.acceptedHint')}</p>}
                </fieldset>
              )}
              {problem && (
                <p className="alert error" role="alert">
                  {t(problem)}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <div className="actions">
        {(['MULTICHOICE', 'TRUEFALSE', 'SHORTANSWER'] as QuestionType[]).map((type) => (
          <button key={type} type="button" className="secondary small" onClick={() => setDrafts((l) => [...l, newQuestion(type)])}>
            {t('quizEdit.add', { type: t(`questionType.${type}`) })}
          </button>
        ))}
      </div>
      <div className="actions">
        <button type="button" onClick={save} disabled={busy} data-testid="save-questions">
          {t('quizEdit.save')}
        </button>
      </div>
    </div>
  );
}
