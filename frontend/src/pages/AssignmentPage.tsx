import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Assignment, type Submission, type SubmissionRow } from '../api';
import { EmptyTrayArt } from '../art';
import { CAN, courseAccess, has } from '../capabilities';
import { Badge } from '../components/badge';
import { courseColor } from '../course-view';
import { bytes, dateTime, duration, grade, statusLabel, timeRemaining } from '../format';
import { handIn, type Stage, type Step } from '../handin';
import { LoadFailed } from '../load-failed';
import { statusTone } from '../status-tone';
import { ErrorBox, Notice, useLoad } from '../ui';

/** One assignment: the student's submission page, or the teacher's list of submissions (REQ-ASG-01..08). */
export default function AssignmentPage() {
  const { id = '' } = useParams();
  const page = useLoad(async () => {
    const assignment = await api.get<Assignment>(`/api/assignment/assignments/${id}`);
    const access = await courseAccess(assignment.course);
    return { assignment, access };
  }, [id]);
  if (!page.data) {
    return page.error ? <LoadFailed title="This assignment did not load" error={page.error} /> : <PageSkeleton />;
  }
  const { assignment, access } = page.data;
  return (
    <div className={`c${courseColor(assignment.course)}`}>
      <p className="crumbs">
        <Link to={`/courses/${assignment.course}`}>{assignment.course}</Link> / {assignment.name}
      </p>
      <header className="hero assignment-hero">
        <h1>{assignment.name}</h1>
        <dl className="facts">
          <div>
            <dt>Opened</dt>
            <dd>{dateTime(assignment.allowSubmissionsFrom)}</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>{dateTime(assignment.dueDate)}</dd>
          </div>
          {assignment.cutoffDate && new Date(assignment.cutoffDate).getTime() > 0 && (
            <div>
              <dt>Cut-off</dt>
              <dd>{dateTime(assignment.cutoffDate)}</dd>
            </div>
          )}
        </dl>
        {assignment.intro && <p>{assignment.intro}</p>}
      </header>
      {has(access, CAN.grade) ? <Submissions assignment={assignment} /> : <MySubmission assignment={assignment} />}
    </div>
  );
}

function Submissions({ assignment }: { assignment: Assignment }) {
  const { data, error } = useLoad(() => api.get<SubmissionRow[]>(`/api/assignment/assignments/${assignment.id}/submissions`), [
    assignment.id,
  ]);
  if (!data) {
    return error ? <LoadFailed title="The submissions did not load" error={error} /> : <PageSkeleton />;
  }
  return (
    <>
      <h2>Submissions</h2>
      {data.length === 0 && <p className="muted">No students to grade in this course yet.</p>}
      {data.length > 0 && (
        <table className="submissions" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">Student</th>
              <th role="columnheader">Status</th>
              <th role="columnheader">Last modified</th>
              <th role="columnheader">Grade</th>
              <th role="columnheader" />
            </tr>
          </thead>
          <tbody role="rowgroup">
            {data.map((s) => (
              <tr role="row" key={s.username} data-testid={`submission-${s.username}`}>
                <td role="cell" className="col-student">
                  {s.fullName}
                </td>
                <td role="cell" className="col-status">
                  <span className="status-cell">
                    <Badge tone={statusTone(s.status)}>{statusLabel(s.status)}</Badge>{' '}
                    {s.attemptNumber > 0 && <span className="muted">(attempt {s.attemptNumber + 1})</span>}
                    {s.late && <Badge tone="danger">Late</Badge>}
                  </span>
                </td>
                <td role="cell" className="col-modified">
                  {dateTime(s.timeModified)}
                </td>
                <td role="cell" className="col-grade">
                  {grade(s.grade, assignment.maxGrade)}
                </td>
                <td role="cell" className="col-action">
                  <Link className="button secondary small" to={`/assignments/${assignment.id}/submissions/${s.username}`}>
                    Grade
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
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
  if (!s) {
    return error ? <LoadFailed title="Your submission did not load" error={error} /> : <PageSkeleton />;
  }
  const { stage, steps } = handIn(s, assignment.submissionDrafts);
  return (
    <div className="handin">
      <div className="handin-main">
        {notice && !editing && <Notice>{notice}</Notice>}
        <section className={`now is-${stage}`}>
          <Steps steps={steps} />
          <Headline stage={stage} s={s} />
          {!editing && (
            <div className="actions">
              {s.canEdit ? (
                <button className={s.canSubmit ? 'secondary' : undefined} onClick={() => setEditing(true)}>
                  {s.status === 'NEW' ? 'Add submission' : 'Edit submission'}
                </button>
              ) : (
                s.editRefusal && <p className="muted">{s.editRefusal.message}</p>
              )}
            </div>
          )}
        </section>

        {editing && (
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
        )}
        {!editing && s.canSubmit && <SubmitForGrading assignment={assignment} submission={s} onDone={reload} />}
      </div>

      <div className="handin-side">
        <h2>Submission status</h2>
        <StatusTable s={s} />
        <AttemptHistory history={s.history} />
      </div>
    </div>
  );
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="steps" aria-label="Progress">
      {steps.map((step, i) => (
        <li key={step.label} className={step.state} aria-current={step.state === 'current' ? 'step' : undefined}>
          <span className="step-dot" aria-hidden="true">
            {step.state === 'done' ? '' : i + 1}
          </span>
          {step.label}
          {step.state === 'done' && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}

/** The short form for the headline; the status table keeps Moodle's wording. */
function timeLeft(seconds: number | null): string {
  if (seconds === null) return timeRemaining(seconds);
  return seconds < 0 ? `${duration(-seconds)} overdue` : `${duration(seconds)} left`;
}

/** The answer at the top of the page: what stands now, and how long there is. */
function Headline({ stage, s }: { stage: Stage; s: Submission }) {
  if (stage === 'graded') {
    return (
      <>
        <p className="now-label">Grade</p>
        <p className="now-big">{grade(s.grade, s.maxGrade)}</p>
      </>
    );
  }
  // Nothing may be changed or submitted any more, though the work was never handed in.
  const closed = stage !== 'submitted' && !s.canEdit && !s.canSubmit;
  return (
    <>
      {s.status === 'NEW' && <EmptyTrayArt />}
      <p className="now-big">{stage === 'submitted' ? 'Handed in' : closed ? 'Closed' : timeLeft(s.timeRemaining)}</p>
      <p>
        {stage === 'submitted' && `On ${dateTime(s.timeModified)}. The grade is still to come.`}
        {stage === 'draft' && 'Saved as a draft. It is not submitted yet.'}
        {stage === 'todo' && (s.status === 'REOPENED' ? 'A new attempt is open.' : 'Nothing handed in yet.')}
      </p>
      {s.grade !== null && (
        <p>
          Grade: <strong>{grade(s.grade, s.maxGrade)}</strong>
        </p>
      )}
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
          <td data-testid="status">
            <Badge tone={statusTone(s.status)}>{statusLabel(s.status)}</Badge>
          </td>
        </tr>
        <tr>
          <th>Grading status</th>
          <td>
            <Badge tone={s.grade === null ? 'neutral' : 'success'}>{s.grade === null ? 'Not graded' : 'Graded'}</Badge>
          </td>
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
              <>
                {' '}
                <Badge tone="danger" testId="late">
                  Late
                </Badge>
              </>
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
    <form className="card edit" onSubmit={save}>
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
          <label className="drop">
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
          {files.length > 0 && (
            <ul className="picked" aria-label="Chosen files">
              {files.map((f) => (
                <li key={f.name}>
                  <strong>{f.name}</strong> <span className="muted">{bytes(f.size)}</span>
                </li>
              ))}
            </ul>
          )}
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
    <form className="card submit-card" onSubmit={submit}>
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

function PageSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        Loading…
      </p>
      <div className="now" aria-hidden="true">
        <span className="bone wide" />
        <span className="bone" />
        <span className="bone wide" />
      </div>
    </>
  );
}
