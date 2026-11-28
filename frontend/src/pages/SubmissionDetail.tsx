import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Assignment, type Submission } from '../api';
import { dateTime, grade, statusLabel } from '../format';
import { ErrorBox, Loading, Notice, useLoad } from '../ui';
import { FileList } from './AssignmentPage';

/** Teacher: one student's submission, grading (REQ-ASG-06/07) and revert to draft (REQ-ASG-08, MDL-87490). */
export default function SubmissionDetail() {
  const { id = '', username = '' } = useParams();
  const { data, error, reload } = useLoad(async () => {
    const [assignment, submission] = await Promise.all([
      api.get<Assignment>(`/api/assignment/assignments/${id}`),
      api.get<Submission>(`/api/assignment/assignments/${id}/submissions/${encodeURIComponent(username)}`),
    ]);
    return { assignment, submission };
  }, [id, username]);
  const [value, setValue] = useState('');
  const [addAttempt, setAddAttempt] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  if (!data) return <Loading error={error} />;
  const { assignment, submission: s } = data;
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
    act(() => api.put(`${base}/grade`, { grade: Number(value), addAttempt }), 'The grade changes were saved.');
  }

  return (
    <>
      <p className="crumbs">
        <Link to={`/assignments/${id}`}>{assignment.name}</Link> / {username}
      </p>
      <h1>{username}</h1>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={actionError} />
      <table className="status" data-testid="submission-status">
        <tbody>
          <tr>
            <th>Attempt</th>
            <td data-testid="attempt">{s.attemptNumber + 1}</td>
          </tr>
          <tr>
            <th>Submission status</th>
            <td data-testid="status">{statusLabel(s.status)}</td>
          </tr>
          <tr>
            <th>Last modified</th>
            <td>
              {dateTime(s.timeModified)}
              {s.late && <span className="tag late">Late</span>}
            </td>
          </tr>
          <tr>
            <th>Files</th>
            <td data-testid="files">{s.files.length ? <FileList files={s.files} /> : 'No files'}</td>
          </tr>
          {s.onlineText && (
            <tr>
              <th>Online text</th>
              <td className="pre">{s.onlineText}</td>
            </tr>
          )}
          <tr>
            <th>Current grade</th>
            <td data-testid="grade">{grade(s.grade, s.maxGrade)}</td>
          </tr>
          {s.history.length > 0 && (
            <tr>
              <th>Previous attempts</th>
              <td data-testid="history">
                {s.history.map((h) => (
                  <div key={h.attemptNumber}>
                    Attempt {h.attemptNumber + 1}: {statusLabel(h.status)}, grade {grade(h.grade, s.maxGrade)}
                  </div>
                ))}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {s.status === 'SUBMITTED' && (
        <div className="actions">
          <button className="secondary" onClick={() => act(() => api.post(`${base}/revert-to-draft`), 'The submission is a draft again.')}>
            Revert the submission to draft
          </button>
        </div>
      )}

      <form className="card" onSubmit={saveGrade}>
        <h2>Grade</h2>
        <label>
          Grade out of {assignment.maxGrade}
          <input name="grade" type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} required />
        </label>
        {assignment.reopenMethod === 'MANUAL' && (
          <label className="inline">
            <input type="checkbox" checked={addAttempt} onChange={(e) => setAddAttempt(e.target.checked)} /> Allow another attempt
          </label>
        )}
        <button type="submit">Save changes</button>
      </form>
    </>
  );
}
