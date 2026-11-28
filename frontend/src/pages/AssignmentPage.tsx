import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Assignment, type Submission, type SubmissionRow } from '../api';
import { CAN, courseAccess, has } from '../capabilities';
import { bytes, dateTime, grade, statusLabel, timeRemaining } from '../format';
import { ErrorBox, Loading, Notice, useLoad } from '../ui';

/** One assignment: the student's submission page, or the teacher's list of submissions (REQ-ASG-01..08). */
export default function AssignmentPage() {
  const { id = '' } = useParams();
  const page = useLoad(async () => {
    const assignment = await api.get<Assignment>(`/api/assignment/assignments/${id}`);
    const access = await courseAccess(assignment.course);
    return { assignment, access };
  }, [id]);
  if (!page.data) return <Loading error={page.error} />;
  const { assignment, access } = page.data;
  return (
    <>
      <p className="crumbs">
        <Link to={`/courses/${assignment.course}`}>{assignment.course}</Link> / {assignment.name}
      </p>
      <h1>{assignment.name}</h1>
      <dl className="facts">
        <dt>Opened</dt>
        <dd>{dateTime(assignment.allowSubmissionsFrom)}</dd>
        <dt>Due</dt>
        <dd>{dateTime(assignment.dueDate)}</dd>
        {assignment.cutoffDate && new Date(assignment.cutoffDate).getTime() > 0 && (
          <>
            <dt>Cut-off</dt>
            <dd>{dateTime(assignment.cutoffDate)}</dd>
          </>
        )}
      </dl>
      {assignment.intro && <p>{assignment.intro}</p>}
      {has(access, CAN.grade) ? <Submissions assignment={assignment} /> : <MySubmission assignment={assignment} />}
    </>
  );
}

function Submissions({ assignment }: { assignment: Assignment }) {
  const { data, error } = useLoad(() => api.get<SubmissionRow[]>(`/api/assignment/assignments/${assignment.id}/submissions`), [
    assignment.id,
  ]);
  if (!data) return <Loading error={error} />;
  return (
    <>
      <h2>Submissions</h2>
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Status</th>
            <th>Last modified</th>
            <th>Grade</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.map((s) => (
            <tr key={s.username} data-testid={`submission-${s.username}`}>
              <td>{s.fullName}</td>
              <td>
                {statusLabel(s.status)} {s.attemptNumber > 0 && <span className="muted">(attempt {s.attemptNumber + 1})</span>}
                {s.late && <span className="tag late">Late</span>}
              </td>
              <td>{dateTime(s.timeModified)}</td>
              <td>{grade(s.grade, assignment.maxGrade)}</td>
              <td>
                <Link to={`/assignments/${assignment.id}/submissions/${s.username}`}>Grade</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function MySubmission({ assignment }: { assignment: Assignment }) {
  const { data: s, error, reload } = useLoad(
    () => api.get<Submission>(`/api/assignment/assignments/${assignment.id}/submission`),
    [assignment.id],
  );
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  if (!s) return <Loading error={error} />;
  return (
    <>
      <h2>Submission status</h2>
      {notice && <Notice>{notice}</Notice>}
      <StatusTable s={s} />

      {s.grade !== null && (
        <p>
          Grade: <strong>{grade(s.grade, s.maxGrade)}</strong>
        </p>
      )}

      <AttemptHistory history={s.history} />

      {editing ? (
        <EditSubmission
          assignment={assignment}
          submission={s}
          onDone={(message) => {
            setEditing(false);
            setNotice(message);
            reload();
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="actions">
          {s.canEdit ? (
            <button onClick={() => setEditing(true)}>{s.status === 'NEW' ? 'Add submission' : 'Edit submission'}</button>
          ) : (
            s.editRefusal && <p className="muted">{s.editRefusal.message}</p>
          )}
        </div>
      )}
      {!editing && s.canSubmit && <SubmitForGrading assignment={assignment} submission={s} onDone={reload} />}
    </>
  );
}

/** Moodle's submission status table for the student. */
function StatusTable({ s }: { s: Submission }) {
  return (
    <table className="status" data-testid="submission-status">
      <tbody>
        {s.maxAttempts !== 1 && (
          <tr>
            <th>Attempt number</th>
            <td>
              This is attempt {s.attemptNumber + 1}
              {s.maxAttempts > 0 && ` (${s.maxAttempts} attempts allowed)`}.
            </td>
          </tr>
        )}
        <tr>
          <th>Submission status</th>
          <td data-testid="status">{statusLabel(s.status)}</td>
        </tr>
        <tr>
          <th>Grading status</th>
          <td>{s.grade === null ? 'Not graded' : 'Graded'}</td>
        </tr>
        <tr>
          <th>Time remaining</th>
          <td>{s.status === 'SUBMITTED' ? 'Assignment was submitted' : timeRemaining(s.timeRemaining)}</td>
        </tr>
        <tr>
          <th>Last modified</th>
          <td>
            {dateTime(s.timeModified)}
            {s.late && (
              <span className="tag late" data-testid="late">
                Late
              </span>
            )}
          </td>
        </tr>
        {s.files.length > 0 && (
          <tr>
            <th>File submissions</th>
            <td>
              <FileList files={s.files} />
            </td>
          </tr>
        )}
        {s.onlineText && (
          <tr>
            <th>Online text</th>
            <td className="pre">{s.onlineText}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function AttemptHistory({ history }: { history: Submission['history'] }) {
  if (history.length === 0) return null;
  return (
    <details>
      <summary>Previous attempts</summary>
      <ul>
        {history.map((h) => (
          <li key={h.attemptNumber}>
            Attempt {h.attemptNumber + 1}: {statusLabel(h.status)}, grade {grade(h.grade)}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function FileList({ files }: { files: Submission['files'] }) {
  return (
    <ul className="files">
      {files.map((f) => (
        <li key={f.id}>
          <a href={f.url} download={f.filename}>
            {f.filename}
          </a>{' '}
          <span className="muted">{bytes(f.size)}</span>
        </li>
      ))}
    </ul>
  );
}

function EditSubmission({
  assignment,
  submission,
  onDone,
  onCancel,
}: {
  assignment: Assignment;
  submission: Submission;
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(submission.onlineText ?? '');
  const [remove, setRemove] = useState<number[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<unknown>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const body = new FormData();
    if (assignment.onlineTextEnabled) body.append('onlineText', text);
    if (remove.length) body.append('removeFileIds', remove.join(','));
    for (const f of files) body.append('files', f, f.name);
    try {
      await api.post(`/api/assignment/assignments/${assignment.id}/submission`, body);
      onDone('Your changes have been saved.');
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <ErrorBox error={error} />
      {assignment.onlineTextEnabled && (
        <label>
          Online text
          <textarea name="onlineText" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      )}
      {assignment.fileEnabled && (
        <>
          {submission.files.length > 0 && (
            <fieldset>
              <legend>Files</legend>
              {submission.files.map((f) => (
                <label className="inline" key={f.id}>
                  <input
                    type="checkbox"
                    checked={remove.includes(f.id)}
                    onChange={(e) => setRemove((r) => (e.target.checked ? [...r, f.id] : r.filter((x) => x !== f.id)))}
                  />{' '}
                  Remove {f.filename}
                </label>
              ))}
            </fieldset>
          )}
          <label>
            File submissions
            <input
              type="file"
              name="files"
              multiple={assignment.maxFiles > 1}
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
            <span className="muted">
              Maximum file size: {bytes(assignment.maxUploadBytes)}, maximum number of files: {assignment.maxFiles}
              {assignment.acceptedTypes.length > 0 && `, accepted file types: ${assignment.acceptedTypes.join(', ')}`}
            </span>
          </label>
        </>
      )}
      <div className="actions">
        <button type="submit">Save changes</button>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function SubmitForGrading({
  assignment,
  submission,
  onDone,
}: {
  assignment: Assignment;
  submission: Submission;
  onDone: () => void;
}) {
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.post(`/api/assignment/assignments/${assignment.id}/submission/submit`, { acceptStatement: accept });
      onDone();
    } catch (err) {
      setError(err);
    }
  }
  return (
    <form className="card" onSubmit={submit}>
      <h3>Submit for grading</h3>
      <ErrorBox error={error} />
      {submission.statement && (
        <label className="inline">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} /> {submission.statement}
        </label>
      )}
      <p className="muted">Once this assignment is submitted you will not be able to make any more changes.</p>
      <button type="submit">Submit assignment</button>
    </form>
  );
}
