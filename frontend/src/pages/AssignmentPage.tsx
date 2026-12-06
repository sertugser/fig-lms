import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Assignment, type Submission, type SubmissionRow } from '../api';
import { EmptyTrayArt } from '../art';
import { CAN, courseAccess, has } from '../capabilities';
import { Badge } from '../components/badge';
import { GroupFilter, groupQuery } from '../components/group-filter';
import { courseColor } from '../course-view';
import { bytes, dateTime, duration, grade, statusLabel, timeRemaining } from '../format';
import { handIn, type Stage, type Step } from '../handin';
import { backendText, t } from '../i18n';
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
    return page.error ? <LoadFailed title={t('assignment.loadFailed')} error={page.error} /> : <PageSkeleton />;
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
            <dt>{t('assignment.opened')}</dt>
            <dd>{dateTime(assignment.allowSubmissionsFrom)}</dd>
          </div>
          <div>
            <dt>{t('common.due')}</dt>
            <dd>{dateTime(assignment.dueDate)}</dd>
          </div>
          {assignment.cutoffDate && new Date(assignment.cutoffDate).getTime() > 0 && (
            <div>
              <dt>{t('common.cutoff')}</dt>
              <dd>{dateTime(assignment.cutoffDate)}</dd>
            </div>
          )}
        </dl>
        {assignment.intro && <p>{assignment.intro}</p>}
        {has(access, CAN.manageActivities) && (
          <div className="actions">
            <Link className="button secondary" to={`/assignments/${assignment.id}/edit`}>
              {t('editAssignment.link')}
            </Link>
          </div>
        )}
      </header>
      {has(access, CAN.grade) ? <Submissions assignment={assignment} /> : <MySubmission assignment={assignment} />}
    </div>
  );
}

function Submissions({ assignment }: { assignment: Assignment }) {
  const [group, setGroup] = useState<number | null>(null);
  const { data, error } = useLoad(
    () => api.get<SubmissionRow[]>(`/api/assignment/assignments/${assignment.id}/submissions${groupQuery(group)}`),
    [assignment.id, group],
  );
  if (!data) {
    return error ? <LoadFailed title={t('assignment.submissionsFailed')} error={error} /> : <PageSkeleton />;
  }
  return (
    <>
      <h2>{t('assignment.submissions')}</h2>
      <GroupFilter course={assignment.course} value={group} onChange={setGroup} />
      {data.length === 0 && <p className="muted">{t('assignment.noStudents')}</p>}
      {data.length > 0 && (
        <table className="submissions" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">{t('common.student')}</th>
              <th role="columnheader">{t('common.status')}</th>
              <th role="columnheader">{t('common.lastModified')}</th>
              <th role="columnheader">{t('common.grade')}</th>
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
                    {s.attemptNumber > 0 && <span className="muted">{t('assignment.attempt', { n: s.attemptNumber + 1 })}</span>}
                    {s.late && <Badge tone="danger">{t('common.late')}</Badge>}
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
                    {t('common.grade')}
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
    return error ? <LoadFailed title={t('assignment.mineFailed')} error={error} /> : <PageSkeleton />;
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
                  {s.status === 'NEW' ? t('assignment.add') : t('assignment.edit')}
                </button>
              ) : (
                s.editRefusal && <p className="muted">{backendText(s.editRefusal.code, s.editRefusal.message)}</p>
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
        <h2>{t('common.submissionStatus')}</h2>
        <StatusTable s={s} />
        <AttemptHistory history={s.history} />
      </div>
    </div>
  );
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="steps" aria-label={t('assignment.progress')}>
      {steps.map((step, i) => (
        <li key={step.label} className={step.state} aria-current={step.state === 'current' ? 'step' : undefined}>
          <span className="step-dot" aria-hidden="true">
            {step.state === 'done' ? '' : i + 1}
          </span>
          {step.label}
          {step.state === 'done' && <span className="sr-only"> {t('common.done')}</span>}
        </li>
      ))}
    </ol>
  );
}

/** The short form for the headline; the status table keeps Moodle's wording. */
function timeLeft(seconds: number | null): string {
  if (seconds === null) return timeRemaining(seconds);
  return seconds < 0 ? t('assignment.overdue', { time: duration(-seconds) }) : t('assignment.left', { time: duration(seconds) });
}

/** The answer at the top of the page: what stands now, and how long there is. */
function Headline({ stage, s }: { stage: Stage; s: Submission }) {
  if (stage === 'graded') {
    return (
      <>
        <p className="now-label">{t('common.grade')}</p>
        <p className="now-big">{grade(s.grade, s.maxGrade)}</p>
      </>
    );
  }
  // Nothing may be changed or submitted any more, though the work was never handed in.
  const closed = stage !== 'submitted' && !s.canEdit && !s.canSubmit;
  return (
    <>
      {s.status === 'NEW' && <EmptyTrayArt />}
      <p className="now-big">{stage === 'submitted' ? t('assignment.handedIn') : closed ? t('assignment.closed') : timeLeft(s.timeRemaining)}</p>
      <p>
        {stage === 'submitted' && t('assignment.handedInOn', { date: dateTime(s.timeModified) })}
        {stage === 'draft' && t('assignment.draftSaved')}
        {stage === 'todo' && (s.status === 'REOPENED' ? t('assignment.newAttempt') : t('assignment.nothingYet'))}
      </p>
      {s.grade !== null && (
        <p>
          {t('assignment.gradeLine')}
          <strong>{grade(s.grade, s.maxGrade)}</strong>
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
            <th>{t('assignment.attemptNumber')}</th>
            <td>
              {t('assignment.thisAttempt', { n: s.attemptNumber + 1 })}
              {s.maxAttempts > 0 && t('assignment.attemptsAllowed', { n: s.maxAttempts })}.
            </td>
          </tr>
        )}
        <tr>
          <th>{t('common.submissionStatus')}</th>
          <td data-testid="status">
            <Badge tone={statusTone(s.status)}>{statusLabel(s.status)}</Badge>
          </td>
        </tr>
        <tr>
          <th>{t('assignment.gradingStatus')}</th>
          <td>
            <Badge tone={s.grade === null ? 'neutral' : 'success'}>{s.grade === null ? t('assignment.notGraded') : t('assignment.graded')}</Badge>
          </td>
        </tr>
        <tr>
          <th>{t('assignment.timeRemaining')}</th>
          <td>{s.status === 'SUBMITTED' ? t('assignment.wasSubmitted') : timeRemaining(s.timeRemaining)}</td>
        </tr>
        <tr>
          <th>{t('common.lastModified')}</th>
          <td>
            {dateTime(s.timeModified)}
            {s.late && (
              <>
                {' '}
                <Badge tone="danger" testId="late">
                  {t('common.late')}
                </Badge>
              </>
            )}
          </td>
        </tr>
        {s.files.length > 0 && (
          <tr>
            <th>{t('common.fileSubmissions')}</th>
            <td>
              <FileList files={s.files} />
            </td>
          </tr>
        )}
        {s.onlineText && (
          <tr>
            <th>{t('common.onlineText')}</th>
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
      <summary>{t('common.previousAttempts')}</summary>
      <ul>
        {history.map((h) => (
          <li key={h.attemptNumber}>
            {t('common.attemptLine', { n: h.attemptNumber + 1, status: statusLabel(h.status), grade: grade(h.grade) })}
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
      onDone(t('assignment.saved'));
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form className="card edit" onSubmit={save}>
      <ErrorBox error={error} />
      {assignment.onlineTextEnabled && (
        <label>
          {t('common.onlineText')}
          <textarea name="onlineText" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      )}
      {assignment.fileEnabled && (
        <>
          {submission.files.length > 0 && (
            <fieldset>
              <legend>{t('assignment.files')}</legend>
              {submission.files.map((f) => (
                <label className="inline" key={f.id}>
                  <input
                    type="checkbox"
                    checked={remove.includes(f.id)}
                    onChange={(e) => setRemove((r) => (e.target.checked ? [...r, f.id] : r.filter((x) => x !== f.id)))}
                  />{' '}
                  {t('assignment.remove', { name: f.filename })}
                </label>
              ))}
            </fieldset>
          )}
          <label className="drop">
            {t('common.fileSubmissions')}
            <input
              type="file"
              name="files"
              multiple={assignment.maxFiles > 1}
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
            <span className="muted">
              {t('assignment.limits', { size: bytes(assignment.maxUploadBytes), n: assignment.maxFiles })}
              {assignment.acceptedTypes.length > 0 && t('assignment.types', { types: assignment.acceptedTypes.join(', ') })}
            </span>
          </label>
          {files.length > 0 && (
            <ul className="picked" aria-label={t('assignment.chosen')}>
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
        <button type="submit">{t('common.save')}</button>
        <button type="button" className="secondary" onClick={onCancel}>
          {t('common.cancel')}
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
      <h3>{t('assignment.submitTitle')}</h3>
      <ErrorBox error={error} />
      {submission.statement && (
        <label className="inline">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} /> {submission.statement}
        </label>
      )}
      <p className="muted">{t('assignment.submitWarning')}</p>
      <button type="submit">{t('assignment.submit')}</button>
    </form>
  );
}

function PageSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        {t('common.loading')}
      </p>
      <div className="now" aria-hidden="true">
        <span className="bone wide" />
        <span className="bone" />
        <span className="bone wide" />
      </div>
    </>
  );
}
