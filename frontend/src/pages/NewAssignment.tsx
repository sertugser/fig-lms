import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Assignment, type ReopenMethod } from '../api';
import { assignmentSummary, type AssignmentForm } from '../assignment-summary';
import { courseColor } from '../course-view';
import { fromLocalInput, toLocalInput } from '../format';
import { ErrorBox } from '../ui';

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Midnight {@code days} calendar days from today (not days × 24 h, which is off by an hour across a DST change). */
function daysFromToday(days: number): Date {
  const d = startOfToday();
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Teacher: add an assignment (REQ-ASG-01, REQ-ASG-05..07; FLOW-03). The fields are Moodle's, with its defaults:
 * submissions from today, due in 7 days, no cut-off date. The backend checks the date rules.
 */
export default function NewAssignment() {
  const { shortname = '' } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    intro: '',
    fromOn: true,
    from: toLocalInput(startOfToday().toISOString()),
    dueOn: true,
    due: toLocalInput(daysFromToday(7).toISOString()),
    cutoffOn: false,
    cutoff: toLocalInput(daysFromToday(8).toISOString()),
    onlineText: false,
    files: true,
    maxFiles: 20,
    maxBytes: 0,
    drafts: false,
    statement: false,
    maxGrade: 100,
    gradePass: '',
    reopen: 'UNTIL_PASS' as ReopenMethod,
    maxAttempts: 1,
  });
  const [error, setError] = useState<unknown>(null);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const created = await api.post<Assignment>(`/api/assignment/courses/${encodeURIComponent(shortname)}/assignments`, {
        name: form.name,
        intro: form.intro,
        allowSubmissionsFrom: fromLocalInput(form.fromOn ? form.from : ''),
        dueDate: fromLocalInput(form.dueOn ? form.due : ''),
        cutoffDate: fromLocalInput(form.cutoffOn ? form.cutoff : ''),
        onlineTextEnabled: form.onlineText,
        fileEnabled: form.files,
        maxFiles: form.maxFiles,
        maxBytes: form.maxBytes,
        submissionDrafts: form.drafts,
        requireStatement: form.statement,
        maxGrade: form.maxGrade,
        gradePass: form.gradePass === '' ? null : Number(form.gradePass),
        reopenMethod: form.reopen,
        maxAttempts: form.maxAttempts,
      });
      navigate(`/assignments/${created.id}`);
    } catch (err) {
      setError(err);
    }
  }

  const date = (label: string, on: 'fromOn' | 'dueOn' | 'cutoffOn', value: 'from' | 'due' | 'cutoff') => (
    <div className="date-row">
      <label className="inline">
        <input type="checkbox" checked={form[on]} onChange={(e) => set(on, e.target.checked)} /> {label}
      </label>
      <input
        type="datetime-local"
        aria-label={label}
        value={form[value]}
        disabled={!form[on]}
        onChange={(e) => set(value, e.target.value)}
      />
    </div>
  );

  return (
    <div className={`c${courseColor(shortname)}`}>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / New assignment
      </p>
      <header className="hero form-hero">
        <h1>Add an assignment</h1>
        <p>For the students of {shortname}</p>
      </header>
      <div className="authoring">
        <form className="assignment-form" onSubmit={submit}>
          <ErrorBox error={error} />
          <div className="panel">
            <label>
              Assignment name
              <input name="name" value={form.name} onChange={(e) => set('name', e.target.value)} required />
            </label>
            <label>
              Description
              <textarea name="intro" value={form.intro} onChange={(e) => set('intro', e.target.value)} rows={3} />
            </label>
          </div>

          <fieldset>
            <legend>Availability</legend>
            {date('Allow submissions from', 'fromOn', 'from')}
            {date('Due date', 'dueOn', 'due')}
            {date('Cut-off date', 'cutoffOn', 'cutoff')}
          </fieldset>

          <fieldset>
            <legend>Submission types</legend>
            <label className="inline">
              <input type="checkbox" checked={form.onlineText} onChange={(e) => set('onlineText', e.target.checked)} /> Online text
            </label>
            <label className="inline">
              <input type="checkbox" checked={form.files} onChange={(e) => set('files', e.target.checked)} /> File submissions
            </label>
            {form.files && (
              <div className="grid2">
                <label>
                  Maximum number of uploaded files
                  <input type="number" min={1} max={100} value={form.maxFiles} onChange={(e) => set('maxFiles', Number(e.target.value))} />
                </label>
                <label>
                  Maximum submission size
                  <select value={form.maxBytes} onChange={(e) => set('maxBytes', Number(e.target.value))}>
                    <option value={0}>Site upload limit</option>
                    <option value={1024 * 1024}>1 MB</option>
                    <option value={5 * 1024 * 1024}>5 MB</option>
                    <option value={10 * 1024 * 1024}>10 MB</option>
                  </select>
                </label>
              </div>
            )}
          </fieldset>

          <fieldset>
            <legend>Submission settings</legend>
            <label className="inline">
              <input type="checkbox" checked={form.drafts} onChange={(e) => set('drafts', e.target.checked)} /> Require students to
              click the submit button
            </label>
            <label className="inline">
              <input type="checkbox" checked={form.statement} onChange={(e) => set('statement', e.target.checked)} /> Require that
              students accept the submission statement
            </label>
            <div className="grid2">
              <label>
                Additional attempts
                <select value={form.reopen} onChange={(e) => set('reopen', e.target.value as ReopenMethod)}>
                  <option value="MANUAL">Manually</option>
                  <option value="AUTOMATIC">Automatically</option>
                  <option value="UNTIL_PASS">Automatically until pass</option>
                </select>
              </label>
              <label>
                Maximum attempts
                <select value={form.maxAttempts} onChange={(e) => set('maxAttempts', Number(e.target.value))}>
                  <option value={-1}>Unlimited</option>
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Grade</legend>
            <div className="grid2">
              <label>
                Maximum grade
                <input type="number" min={1} step="any" value={form.maxGrade} onChange={(e) => set('maxGrade', Number(e.target.value))} />
              </label>
              <label>
                Grade to pass
                <input type="number" min={0} step="any" value={form.gradePass} onChange={(e) => set('gradePass', e.target.value)} />
              </label>
            </div>
          </fieldset>

          <div className="actions">
            <button type="submit">Save and display</button>
            <Link className="button secondary" to={`/courses/${shortname}`}>
              Cancel
            </Link>
          </div>
        </form>
        <Summary name={form.name} form={form} />
      </div>
    </div>
  );
}

/** The assignment as it will read, kept beside the form while it is filled in. */
function Summary({ name, form }: { name: string; form: AssignmentForm }) {
  return (
    <aside className="summary" aria-labelledby="summary-title">
      <h2 id="summary-title">What students will see</h2>
      {/* Not a heading: the only heading with the assignment's name is the one of its own page. */}
      <p className="summary-name">{name || 'Name not written yet'}</p>
      <dl>
        {assignmentSummary(form).map((line) => (
          <div key={line.label}>
            <dt>{line.label}</dt>
            <dd>{line.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
