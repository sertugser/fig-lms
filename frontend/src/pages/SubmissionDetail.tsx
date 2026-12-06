import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Assignment, type Submission } from '../api';
import { CAN, courseAccess, has } from '../capabilities';
import { Badge } from '../components/badge';
import { StudentSettings } from '../components/student-settings';
import { courseColor } from '../course-view';
import { dateTime, grade, statusLabel } from '../format';
import { Meter } from '../grade-meter';
import { gradeView, type GradeLook } from '../grade-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { statusTone } from '../status-tone';
import { ErrorBox, Notice, useLoad } from '../ui';
import { FileList } from './AssignmentPage';

/** Teacher: one student's submission, grading (REQ-ASG-06/07) and revert to draft (REQ-ASG-08, MDL-87490). */
export default function SubmissionDetail() {
  const { id = '', username = '' } = useParams();
  const { data, error, reload } = useLoad(async () => {
    const [assignment, submission] = await Promise.all([
      api.get<Assignment>(`/api/assignment/assignments/${id}`),
      api.get<Submission>(`/api/assignment/assignments/${id}/submissions/${encodeURIComponent(username)}`),
    ]);
    const access = await courseAccess(assignment.course);
    return { assignment, submission, access };
  }, [id, username]);
  const [value, setValue] = useState('');
  const [addAttempt, setAddAttempt] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  if (!data) return error ? <LoadFailed title={t('grading.loadFailed')} error={error} /> : <GradingSkeleton />;
  const { assignment, submission: s, access } = data;
  const base = `/api/assignment/assignments/${id}/submissions/${encodeURIComponent(username)}`;

  async function act(what: () => Promise<unknown>, message: string) {
    setActionError(null);
    setNotice(null);
    try {
      await what();
      setNotice(message);
      reload();
    } catch (e) {
      setActionError(e);
    }
  }

  function saveGrade(e: FormEvent) {
    e.preventDefault();
    act(() => api.put(`${base}/grade`, { grade: Number(value), addAttempt }), t('grading.saved'));
  }

  // What the number being typed would look like to the student.
  const preview = gradeView(value === '' ? null : Number(value), assignment.maxGrade, assignment.gradePass);
  return (
    <div className={`c${courseColor(assignment.course)}`}>
      <p className="crumbs">
        <Link to={`/assignments/${id}`}>{assignment.name}</Link> / {username}
      </p>
      <header className="hero grading-hero">
        <h1>{username}</h1>
        <p>
          {t('grading.for', { name: assignment.name, date: dateTime(assignment.dueDate) })}
        </p>
      </header>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={actionError} />
      <div className="grading">
        <section className="work">
          <h2>{t('grading.submission')}</h2>
          <table className="status" data-testid="submission-status">
            <tbody>
              <tr>
                <th>{t('grading.attempt')}</th>
                <td data-testid="attempt">{s.attemptNumber + 1}</td>
              </tr>
              <tr>
                <th>{t('common.submissionStatus')}</th>
                <td data-testid="status">
                  <Badge tone={statusTone(s.status)}>{statusLabel(s.status)}</Badge>
                </td>
              </tr>
              <tr>
                <th>{t('common.lastModified')}</th>
                <td>
                  {dateTime(s.timeModified)}
                  {s.late && (
                    <>
                      {' '}
                      <Badge tone="danger">{t('common.late')}</Badge>
                    </>
                  )}
                </td>
              </tr>
              <tr>
                <th>{t('assignment.files')}</th>
                <td data-testid="files">{s.files.length ? <FileList files={s.files} /> : t('grading.noFiles')}</td>
              </tr>
              {s.onlineText && (
                <tr>
                  <th>{t('common.onlineText')}</th>
                  <td className="pre">{s.onlineText}</td>
                </tr>
              )}
              <tr>
                <th>{t('grading.current')}</th>
                <td data-testid="grade">{grade(s.grade, s.maxGrade)}</td>
              </tr>
              {s.history.length > 0 && (
                <tr>
                  <th>{t('common.previousAttempts')}</th>
                  <td data-testid="history">
                    {s.history.map((h) => (
                      <div key={h.attemptNumber}>
                        {t('common.attemptLine', { n: h.attemptNumber + 1, status: statusLabel(h.status), grade: grade(h.grade, s.maxGrade) })}
                      </div>
                    ))}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {s.status === 'SUBMITTED' && (
            <div className="actions">
              <button className="secondary" onClick={() => act(() => api.post(`${base}/revert-to-draft`), t('grading.reverted'))}>
                {t('grading.revert')}
              </button>
            </div>
          )}
        </section>

        <form className="card grade-form" onSubmit={saveGrade}>
          <h2>{t('common.grade')}</h2>
          <label className="grade-input">
            {t('grading.outOf', { max: assignment.maxGrade })}
            <input name="grade" type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} required />
          </label>
          <div className={preview.verdict ? `preview ${preview.verdict}` : 'preview'}>
            <Meter look={preview} />
            <p>{passLine(preview.verdict, assignment.gradePass)}</p>
          </div>
          {assignment.reopenMethod === 'MANUAL' && (
            <label className="inline">
              <input type="checkbox" checked={addAttempt} onChange={(e) => setAddAttempt(e.target.checked)} /> {t('grading.another')}
            </label>
          )}
          <button type="submit">{t('common.save')}</button>
        </form>
      </div>
      <StudentSettings assignment={assignment} submission={s} mayOverride={has(access, CAN.manageActivities)} onChange={reload} />
    </div>
  );
}

/** The pass mark, and where the number being typed stands against it. */
function passLine(verdict: GradeLook['verdict'], pass: number | null): string {
  if (!pass) return t('grading.noPass');
  if (verdict === 'below') return t('grading.below', { n: grade(pass) });
  return verdict === 'passed' ? t('grading.passes', { n: grade(pass) }) : t('grading.passMark', { n: grade(pass) });
}

function GradingSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        {t('common.loading')}
      </p>
      <div className="grading" aria-hidden="true">
        {[0, 1].map((i) => (
          <div key={i} className="card">
            <span className="bone" />
            <span className="bone wide" />
            <span className="bone wide" />
          </div>
        ))}
      </div>
    </>
  );
}
