import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type Assignment, type CourseDetails, type ReopenMethod, type Section } from '../api';
import { bodyOf, formOf, newForm, type AssignmentFormState } from '../assignment-form';
import { assignmentSummary, type AssignmentForm } from '../assignment-summary';
import { courseColor } from '../course-view';
import { sectionTitle } from '../section-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ErrorBox, useLoad } from '../ui';

/**
 * Teacher: add an assignment (REQ-ASG-01, REQ-ASG-05..07; FLOW-03). The fields are Moodle's, with its defaults:
 * submissions from today, due in 7 days, no cut-off date. The backend checks the date rules.
 */
export default function NewAssignment() {
  const { shortname = '' } = useParams();
  const [params] = useSearchParams();
  const section = Number(params.get('section') ?? 0);
  return (
    <AssignmentEditor
      course={shortname}
      initial={{ ...newForm(), section: Number.isInteger(section) && section >= 0 ? section : 0 }}
      title={t('newAssignment.title')}
      crumb={t('newAssignment.crumb')}
      save={(body) => api.post<Assignment>(`/api/assignment/courses/${encodeURIComponent(shortname)}/assignments`, body)}
    />
  );
}

/** Teacher: change the settings of an assignment (moodle/course:manageactivities), with the same form. */
export function EditAssignment() {
  const { id = '' } = useParams();
  const { data, error } = useLoad(() => api.get<Assignment>(`/api/assignment/assignments/${id}`), [id]);
  if (!data) return error ? <LoadFailed title={t('assignment.loadFailed')} error={error} /> : <p className="muted">{t('common.loading')}</p>;
  return (
    <AssignmentEditor
      course={data.course}
      initial={formOf(data)}
      title={t('editAssignment.title', { name: data.name })}
      crumb={t('editAssignment.crumb')}
      save={(body) => api.put<Assignment>(`/api/assignment/assignments/${data.id}`, body)}
    />
  );
}

function AssignmentEditor({
  course: shortname,
  initial,
  title,
  crumb,
  save,
}: {
  course: string;
  initial: AssignmentFormState;
  title: string;
  crumb: string;
  save: (body: ReturnType<typeof bodyOf>) => Promise<Assignment>;
}) {
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const sections = useLoad(async () => {
    const c = encodeURIComponent(shortname);
    const [list, details] = await Promise.all([api.get<Section[]>(`/api/course/courses/${c}/sections`), api.get<CourseDetails>(`/api/course/courses/${c}`)]);
    return list.map((s) => ({ section: s.section, title: sectionTitle(s, details.options.format) }));
  }, [shortname]);
  const [error, setError] = useState<unknown>(null);
  const set = <K extends keyof AssignmentFormState>(key: K, value: AssignmentFormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const saved = await save(bodyOf(form));
      navigate(`/assignments/${saved.id}`);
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
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / {crumb}
      </p>
      <header className="hero form-hero">
        <h1>{title}</h1>
        <p>{t('newAssignment.for', { course: shortname })}</p>
      </header>
      <div className="authoring">
        <form className="assignment-form" onSubmit={submit}>
          <ErrorBox error={error} />
          <div className="panel">
            <label>
              {t('newAssignment.name')}
              <input name="name" value={form.name} onChange={(e) => set('name', e.target.value)} required />
            </label>
            <label>
              {t('newAssignment.description')}
              <textarea name="intro" value={form.intro} onChange={(e) => set('intro', e.target.value)} rows={3} />
            </label>
            {sections.data && (
              <label>
                {t('newAssignment.section')}
                <select value={form.section} onChange={(e) => set('section', Number(e.target.value))}>
                  {sections.data.map((s) => (
                    <option key={s.section} value={s.section}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <fieldset>
            <legend>{t('newAssignment.availability')}</legend>
            {date(t('newAssignment.from'), 'fromOn', 'from')}
            {date(t('newAssignment.due'), 'dueOn', 'due')}
            {date(t('newAssignment.cutoff'), 'cutoffOn', 'cutoff')}
          </fieldset>

          <fieldset>
            <legend>{t('newAssignment.types')}</legend>
            <label className="inline">
              <input type="checkbox" checked={form.onlineText} onChange={(e) => set('onlineText', e.target.checked)} /> {t('common.onlineText')}
            </label>
            <label className="inline">
              <input type="checkbox" checked={form.files} onChange={(e) => set('files', e.target.checked)} /> {t('common.fileSubmissions')}
            </label>
            {form.files && (
              <div className="grid2">
                <label>
                  {t('newAssignment.maxFiles')}
                  <input type="number" min={1} max={100} value={form.maxFiles} onChange={(e) => set('maxFiles', Number(e.target.value))} />
                </label>
                <label>
                  {t('newAssignment.maxSize')}
                  <select value={form.maxBytes} onChange={(e) => set('maxBytes', Number(e.target.value))}>
                    <option value={0}>{t('newAssignment.siteLimit')}</option>
                    <option value={1024 * 1024}>1 MB</option>
                    <option value={5 * 1024 * 1024}>5 MB</option>
                    <option value={10 * 1024 * 1024}>10 MB</option>
                  </select>
                </label>
              </div>
            )}
          </fieldset>

          <fieldset>
            <legend>{t('newAssignment.settings')}</legend>
            <label className="inline">
              <input type="checkbox" checked={form.drafts} onChange={(e) => set('drafts', e.target.checked)} />{' '}
              {t('newAssignment.drafts')}
            </label>
            <label className="inline">
              <input type="checkbox" checked={form.statement} onChange={(e) => set('statement', e.target.checked)} />{' '}
              {t('newAssignment.statement')}
            </label>
            <div className="grid2">
              <label>
                {t('newAssignment.reopen')}
                <select value={form.reopen} onChange={(e) => set('reopen', e.target.value as ReopenMethod)}>
                  <option value="MANUAL">{t('newAssignment.manual')}</option>
                  <option value="AUTOMATIC">{t('newAssignment.automatic')}</option>
                  <option value="UNTIL_PASS">{t('newAssignment.untilPass')}</option>
                </select>
              </label>
              <label>
                {t('newAssignment.maxAttempts')}
                <select value={form.maxAttempts} onChange={(e) => set('maxAttempts', Number(e.target.value))}>
                  <option value={-1}>{t('newAssignment.unlimited')}</option>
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
            <legend>{t('newAssignment.grade')}</legend>
            <div className="grid2">
              <label>
                {t('newAssignment.maxGrade')}
                <input type="number" min={1} step="any" value={form.maxGrade} onChange={(e) => set('maxGrade', Number(e.target.value))} />
              </label>
              <label>
                {t('newAssignment.gradePass')}
                <input type="number" min={0} step="any" value={form.gradePass} onChange={(e) => set('gradePass', e.target.value)} />
              </label>
            </div>
          </fieldset>

          <div className="actions">
            <button type="submit">{t('newAssignment.save')}</button>
            <Link className="button secondary" to={`/courses/${shortname}`}>
              {t('common.cancel')}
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
      <h2 id="summary-title">{t('newAssignment.preview')}</h2>
      {/* Not a heading: the only heading with the assignment's name is the one of its own page. */}
      <p className="summary-name">{name || t('newAssignment.noName')}</p>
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
