import { useState } from 'react';
import { api, type CompletionSettings, type CompletionStatus, type CriterionInput, type CriterionType, type Role } from '../api';
import { blankCriterion, cleanCriteria, criterionText, CRITERION_TYPES, GROUPED_TYPES } from '../completion-view';
import { fromLocalInput, isSet, toLocalInput } from '../format';
import { t } from '../i18n';
import { ErrorBox, Notice, useLoad } from '../ui';

const STAFF_ROLES: Role[] = ['EDITING_TEACHER', 'TEACHER', 'MANAGER'];

/**
 * Course completion criteria (REQ-ADV-05), for staff with moodle/course:update: what makes the course complete,
 * whether all or any of the criteria are needed, and the same choice inside activities, courses and roles.
 */
export function CompletionCriteriaCard({ course, courses }: { course: string; courses: string[] }) {
  const c = encodeURIComponent(course);
  const page = useLoad(() => api.get<CompletionSettings>(`/api/advising/courses/${c}/completion-settings`), [course]);
  if (!page.data) return page.error ? <ErrorBox error={page.error} /> : <p className="muted">{t('common.loading')}</p>;
  return <CriteriaEditor course={course} settings={page.data} courses={courses.filter((x) => x !== course)} />;
}

function CriteriaEditor({ course, settings, courses }: { course: string; settings: CompletionSettings; courses: string[] }) {
  const [overall, setOverall] = useState(settings.overall);
  const [methods, setMethods] = useState(settings.methods);
  const [criteria, setCriteria] = useState<CriterionInput[]>(settings.criteria);
  const [adding, setAdding] = useState<CriterionType>('SELF');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const firstActivity = settings.activities[0]?.key ?? null;

  async function save() {
    setNotice(null);
    setError(null);
    try {
      await api.put(`/api/advising/courses/${encodeURIComponent(course)}/completion-criteria`, { overall, methods, criteria: cleanCriteria(criteria) });
      setNotice(t('completion.saved'));
    } catch (e) {
      setError(e);
    }
  }
  const change = (i: number, next: CriterionInput) => setCriteria((list) => list.map((x, j) => (j === i ? next : x)));
  const used = new Set(criteria.map((x) => x.type));

  return (
    <section className="card" aria-labelledby="completion-title">
      <h2 id="completion-title">{t('completion.title')}</h2>
      <p className="muted">{t('completion.hint')}</p>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      {criteria.length === 0 ? (
        <p className="muted">{t('completion.none')}</p>
      ) : (
        <ul className="criteria-list" data-testid="completion-criteria">
          {criteria.map((x, i) => (
            <li key={i}>
              <CriterionFields
                criterion={x}
                activities={settings.activities}
                courses={courses}
                onChange={(next) => change(i, next)}
                onRemove={() => setCriteria((list) => list.filter((_, j) => j !== i))}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="inline-form">
        <label>
          {t('completion.addType')}
          <select value={adding} onChange={(e) => setAdding(e.target.value as CriterionType)}>
            {CRITERION_TYPES.map((type) => (
              <option key={type} value={type} disabled={(type === 'ACTIVITY' && !firstActivity) || (type === 'COURSE' && courses.length === 0)}>
                {t(`criterion.${type}`)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="secondary" onClick={() => setCriteria((list) => [...list, blankCriterion(adding, firstActivity, courses[0] ?? null)])}>
          {t('completion.add')}
        </button>
      </div>
      <AllOrAny label={t('completion.overall')} value={overall} onChange={setOverall} />
      {GROUPED_TYPES.filter((type) => used.has(type)).map((type) => (
        <AllOrAny
          key={type}
          label={t('completion.within', { type: t(`criterion.${type}`) })}
          value={methods[type] ?? 'ALL'}
          onChange={(v) => setMethods((m) => ({ ...m, [type]: v }))}
        />
      ))}
      <button type="button" onClick={save}>
        {t('completion.save')}
      </button>
    </section>
  );
}

function AllOrAny({ label, value, onChange }: { label: string; value: 'ALL' | 'ANY'; onChange: (v: 'ALL' | 'ANY') => void }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as 'ALL' | 'ANY')}>
        <option value="ALL">{t('completion.all')}</option>
        <option value="ANY">{t('completion.any')}</option>
      </select>
    </label>
  );
}

function CriterionFields({
  criterion: x,
  activities,
  courses,
  onChange,
  onRemove,
}: {
  criterion: CriterionInput;
  activities: { key: string; name: string }[];
  courses: string[];
  onChange: (next: CriterionInput) => void;
  onRemove: () => void;
}) {
  const label = t(`criterion.${x.type}`);
  return (
    <div className="inline-form criterion">
      <strong>{label}</strong>
      {x.type === 'ACTIVITY' && (
        <select aria-label={label} value={x.activityKey ?? ''} onChange={(e) => onChange({ ...x, activityKey: e.target.value })}>
          {activities.map((a) => (
            <option key={a.key} value={a.key}>
              {a.name}
            </option>
          ))}
        </select>
      )}
      {x.type === 'COURSE' && (
        <select aria-label={label} value={x.otherCourse ?? ''} onChange={(e) => onChange({ ...x, otherCourse: e.target.value })}>
          {courses.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}
      {x.type === 'ROLE' && (
        <select aria-label={label} value={x.role ?? 'EDITING_TEACHER'} onChange={(e) => onChange({ ...x, role: e.target.value as Role })}>
          {STAFF_ROLES.map((r) => (
            <option key={r} value={r}>
              {t(`role.${r}`)}
            </option>
          ))}
        </select>
      )}
      {x.type === 'GRADE' && (
        <input type="number" step="any" min={0} aria-label={label} value={x.gradePass ?? ''} onChange={(e) => onChange({ ...x, gradePass: e.target.value === '' ? null : Number(e.target.value) })} />
      )}
      {x.type === 'DATE' && (
        <input
          type="datetime-local"
          aria-label={label}
          value={isSet(x.timeEnd) ? toLocalInput(x.timeEnd) : ''}
          onChange={(e) => onChange({ ...x, timeEnd: e.target.value ? fromLocalInput(e.target.value) : null })}
        />
      )}
      <button type="button" className="quiet small" onClick={onRemove}>
        {t('completion.remove')}
      </button>
    </div>
  );
}

/** The student's own progress towards completing the course, with "I have completed this course" when allowed. */
export function MyCompletion({ course, username }: { course: string; username: string }) {
  const c = encodeURIComponent(course);
  const page = useLoad(() => api.get<CompletionStatus>(`/api/advising/courses/${c}/completion/${encodeURIComponent(username)}`), [course, username]);
  const [error, setError] = useState<unknown>(null);
  const status = page.data;
  if (!status?.tracked) return null;
  const selfOpen = status.criteria.some((x) => x.type === 'SELF' && !x.met);

  async function markSelf() {
    setError(null);
    try {
      await api.post(`/api/advising/courses/${c}/completion/self`);
      page.reload();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <section className="card my-completion" aria-labelledby="my-completion-title" data-testid="my-completion">
      <h2 id="my-completion-title">{status.complete ? t('completion.complete') : t('completion.progress')}</h2>
      <ErrorBox error={error} />
      <CriteriaStatus status={status} />
      {selfOpen && (
        <button type="button" onClick={markSelf}>
          {t('completion.markSelf')}
        </button>
      )}
    </section>
  );
}

export function CriteriaStatus({ status }: { status: CompletionStatus }) {
  return (
    <ul className="criteria-status">
      {status.criteria.map((x) => (
        <li key={x.id} className={x.met ? 'met' : undefined}>
          <span aria-hidden="true">{x.met ? '✓' : '○'}</span> {criterionText(x)}
          <span className="sr-only"> {x.met ? t('completion.met') : t('completion.notMet')}</span>
        </li>
      ))}
    </ul>
  );
}
