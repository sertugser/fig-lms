import { useState, type FormEvent, type ReactNode } from 'react';
import { api, type Assignment, type Submission } from '../api';
import { dateTime, fromLocalInput, isSet, toLocalInput } from '../format';
import { t } from '../i18n';
import { ErrorBox, Notice } from '../ui';

/**
 * What a teacher can change for one student of an assignment (REQ-ASG-02..04): own dates (user override, editing
 * teacher), an extension of the due date, a lock on the submission, and one more attempt. Moodle's grading table
 * actions "Grant extension", "Prevent submission changes", "User overrides" and "Allow another attempt".
 */
export function StudentSettings({
  assignment,
  submission: s,
  mayOverride,
  onChange,
}: {
  assignment: Assignment;
  submission: Submission;
  mayOverride: boolean;
  onChange: () => void;
}) {
  const base = `/api/assignment/assignments/${assignment.id}`;
  const user = encodeURIComponent(s.username);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  async function act(action: () => Promise<unknown>, done: string) {
    setNotice(null);
    setError(null);
    try {
      await action();
      setNotice(done);
      onChange();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <section className="card student-settings" aria-labelledby="student-settings-title">
      <h2 id="student-settings-title">{t('studentSettings.title')}</h2>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      <dl className="facts compact" data-testid="student-dates">
        <Fact label={t('common.due')}>{dateTime(s.effectiveDueDate)}</Fact>
        <Fact label={t('common.cutoff')}>{isSet(s.cutoffDate) ? dateTime(s.cutoffDate) : t('studentSettings.none')}</Fact>
        <Fact label={t('studentSettings.extension')}>{isSet(s.extensionDueDate) ? dateTime(s.extensionDueDate) : t('studentSettings.none')}</Fact>
      </dl>
      <Extension
        current={s.extensionDueDate}
        onSave={(date) =>
          act(() => api.put(`${base}/extensions/${user}`, { extensionDueDate: date }), date ? t('studentSettings.extended') : t('studentSettings.extensionRemoved'))
        }
      />
      {mayOverride && (
        <Override
          onSave={(dates) => act(() => api.put(`${base}/overrides/${user}`, dates), t('studentSettings.overrideSaved'))}
          onRemove={() => act(() => api.delete(`${base}/overrides/${user}`), t('studentSettings.overrideRemoved'))}
        />
      )}
      <LockToggle
        current={s.locked}
        onChange={(locked) => act(() => api.put(`${base}/locks/${user}`, { locked }), locked ? t('studentSettings.locked') : t('studentSettings.unlocked'))}
      />
      <button type="button" className="secondary" onClick={() => act(() => api.post(`${base}/submissions/${user}/attempts`), t('studentSettings.attemptAdded'))}>
        {t('studentSettings.addAttempt')}
      </button>
    </section>
  );
}

/** The box turns at once; the saved state comes back with the reload. */
function LockToggle({ current, onChange }: { current: boolean; onChange: (locked: boolean) => void }) {
  const [locked, setLocked] = useState(current);
  return (
    <label className="inline">
      <input
        type="checkbox"
        checked={locked}
        onChange={(e) => {
          setLocked(e.target.checked);
          onChange(e.target.checked);
        }}
      />{' '}
      {t('studentSettings.lock')}
    </label>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Extension({ current, onSave }: { current: string | null; onSave: (date: string | null) => void }) {
  const [value, setValue] = useState(isSet(current) ? toLocalInput(current) : '');
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave(value ? fromLocalInput(value) : null);
  }
  return (
    <form className="inline-form" onSubmit={submit}>
      <label>
        {t('studentSettings.extensionDate')}
        <input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button type="submit" className="secondary">
        {t('studentSettings.saveExtension')}
      </button>
      {isSet(current) && (
        <button type="button" className="quiet" onClick={() => onSave(null)}>
          {t('studentSettings.removeExtension')}
        </button>
      )}
    </form>
  );
}

/** Dates for this student only. An empty field keeps the assignment's date. */
function Override({ onSave, onRemove }: { onSave: (dates: Record<string, string | null>) => void; onRemove: () => void }) {
  const [from, setFrom] = useState('');
  const [due, setDue] = useState('');
  const [cutoff, setCutoff] = useState('');
  const iso = (v: string) => (v ? fromLocalInput(v) : null);
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({ allowSubmissionsFrom: iso(from), dueDate: iso(due), cutoffDate: iso(cutoff) });
  }
  return (
    <form className="override-form" onSubmit={submit}>
      <h3>{t('studentSettings.override')}</h3>
      <p className="muted">{t('studentSettings.overrideHint')}</p>
      <label>
        {t('newAssignment.from')}
        <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <label>
        {t('newAssignment.due')}
        <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      <label>
        {t('newAssignment.cutoff')}
        <input type="datetime-local" value={cutoff} onChange={(e) => setCutoff(e.target.value)} />
      </label>
      <div className="actions">
        <button type="submit" className="secondary">
          {t('studentSettings.saveOverride')}
        </button>
        <button type="button" className="quiet" onClick={onRemove}>
          {t('studentSettings.removeOverride')}
        </button>
      </div>
    </form>
  );
}
