import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type ActivityType, type ActivityView, type CourseDetails, type GradingMethod, type Section } from '../api';
import {
  activityBody,
  activityFormOf,
  completionOptions,
  newActivityForm,
  typeHelp,
  typeLabel,
  type ActivityFormState,
} from '../activity-view';
import { ActivityIcon } from '../art';
import { courseColor } from '../course-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { sectionTitle } from '../section-view';
import { ErrorBox, useLoad } from '../ui';

const TYPES: ActivityType[] = ['QUIZ', 'FORUM', 'PAGE', 'RESOURCE', 'URL'];

/** Teacher: add a quiz, forum, page, file or URL to a section (REQ-ACT-01), the form the chooser opens. */
export default function NewActivity() {
  const { shortname = '' } = useParams();
  const [params] = useSearchParams();
  const type = (TYPES.includes(params.get('type') as ActivityType) ? params.get('type') : 'PAGE') as ActivityType;
  const section = Math.max(0, Number(params.get('section') ?? 0) || 0);
  return (
    <ActivityEditor
      key={type}
      course={shortname}
      initial={newActivityForm(type, section)}
      title={t('activityForm.addTitle', { type: t(typeLabel(type)) })}
      save={(body, files) =>
        api.post<ActivityView>(`/api/activity/courses/${encodeURIComponent(shortname)}/activities`, body).then(async (saved) => {
          if (files.length > 0) await upload(saved.id, files);
          return saved;
        })
      }
    />
  );
}

/** Teacher: change the settings of an activity. */
export function EditActivity() {
  const { id = '' } = useParams();
  const { data, error } = useLoad(() => api.get<ActivityView>(`/api/activity/activities/${id}`), [id]);
  if (!data) return error ? <LoadFailed title={t('activity.loadFailed')} error={error} /> : <p className="muted">{t('common.loading')}</p>;
  return (
    <ActivityEditor
      course={data.course}
      initial={activityFormOf(data)}
      title={t('activityForm.editTitle', { name: data.name })}
      existingFiles={data.files.length}
      save={(body, files) =>
        api.put<ActivityView>(`/api/activity/activities/${data.id}`, body).then(async (saved) => {
          if (files.length > 0) await upload(saved.id, files);
          return saved;
        })
      }
    />
  );
}

function upload(id: number, files: File[]) {
  const form = new FormData();
  files.forEach((f) => form.append('files', f));
  return api.post(`/api/activity/activities/${id}/files`, form);
}

function ActivityEditor({
  course: shortname,
  initial,
  title,
  existingFiles = 0,
  save,
}: {
  course: string;
  initial: ActivityFormState;
  title: string;
  existingFiles?: number;
  save: (body: Record<string, unknown>, files: File[]) => Promise<ActivityView>;
}) {
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const sections = useLoad(async () => {
    const c = encodeURIComponent(shortname);
    const [list, details] = await Promise.all([api.get<Section[]>(`/api/course/courses/${c}/sections`), api.get<CourseDetails>(`/api/course/courses/${c}`)]);
    return list.map((s) => ({ section: s.section, title: sectionTitle(s, details.options.format) }));
  }, [shortname]);
  const set = <K extends keyof ActivityFormState>(key: K, value: ActivityFormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const type = form.type;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const saved = await save(activityBody(form), files);
      navigate(`/activities/${saved.id}`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`c${courseColor(shortname)}`}>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / {t(typeLabel(type))}
      </p>
      <header className="hero form-hero activity-hero">
        <ActivityIcon type={type} />
        <div>
          <h1>{title}</h1>
          <p>{t(typeHelp(type))}</p>
        </div>
      </header>
      <form className="assignment-form activity-form" onSubmit={submit} data-testid="activity-form">
        <ErrorBox error={error} />
        <div className="panel">
          <label>
            {t('activityForm.name')}
            <input name="name" value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={255} required />
          </label>
          <label>
            {t('activityForm.intro')}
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

        {type === 'PAGE' && (
          <fieldset>
            <legend>{t('activityForm.pageContent')}</legend>
            <label>
              {t('activityForm.content')}
              <textarea name="content" value={form.content} onChange={(e) => set('content', e.target.value)} rows={12} required />
            </label>
            <p className="muted small-print">{t('activityForm.contentHint')}</p>
          </fieldset>
        )}

        {type === 'URL' && (
          <fieldset>
            <legend>{t('activityForm.urlLegend')}</legend>
            <label>
              {t('activityForm.url')}
              <input name="url" type="url" value={form.url} onChange={(e) => set('url', e.target.value)} required placeholder="https://" />
            </label>
          </fieldset>
        )}

        {type === 'RESOURCE' && (
          <fieldset>
            <legend>{t('activityForm.files')}</legend>
            {existingFiles > 0 && <p className="muted">{t('activityForm.filesExisting', { n: existingFiles })}</p>}
            <label>
              {t('activityForm.addFiles')}
              <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} data-testid="resource-files" />
            </label>
            {files.length > 0 && (
              <ul className="plain-list">
                {files.map((f) => (
                  <li key={f.name}>{f.name}</li>
                ))}
              </ul>
            )}
            <p className="muted small-print">{t('activityForm.filesHint')}</p>
            <p className="muted small-print">{t('activityForm.privateHint')}</p>
          </fieldset>
        )}

        {type === 'QUIZ' && (
          <>
            <fieldset>
              <legend>{t('activityForm.timing')}</legend>
              <div className="grid2">
                <label>
                  {t('activityForm.openAt')}
                  <input type="datetime-local" value={form.openAt} onChange={(e) => set('openAt', e.target.value)} />
                </label>
                <label>
                  {t('activityForm.closeAt')}
                  <input type="datetime-local" value={form.closeAt} onChange={(e) => set('closeAt', e.target.value)} />
                </label>
              </div>
              <label>
                {t('activityForm.timeLimit')}
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={form.timeLimitMinutes}
                  onChange={(e) => set('timeLimitMinutes', e.target.value)}
                  placeholder={t('activityForm.noLimit')}
                />
              </label>
              <p className="muted small-print">{t('activityForm.timingHint')}</p>
            </fieldset>
            <fieldset>
              <legend>{t('activityForm.grade')}</legend>
              <div className="grid2">
                <label>
                  {t('activityForm.gradeMax')}
                  <input type="number" min={1} max={1000} step="any" value={form.gradeMax} onChange={(e) => set('gradeMax', e.target.value)} required />
                </label>
                <label>
                  {t('activityForm.gradePass')}
                  <input type="number" min={0} step="any" value={form.gradePass} onChange={(e) => set('gradePass', e.target.value)} />
                </label>
                <label>
                  {t('activityForm.attempts')}
                  <select value={form.attemptsAllowed} onChange={(e) => set('attemptsAllowed', Number(e.target.value))}>
                    <option value={0}>{t('activityForm.unlimited')}</option>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t('activityForm.gradingMethod')}
                  <select value={form.gradingMethod} onChange={(e) => set('gradingMethod', e.target.value as GradingMethod)}>
                    {(['HIGHEST', 'AVERAGE', 'FIRST', 'LAST'] as const).map((m) => (
                      <option key={m} value={m}>
                        {t(`gradingMethod.${m}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </fieldset>
          </>
        )}

        <fieldset>
          <legend>{t('activityForm.common')}</legend>
          <label className="inline">
            <input type="checkbox" checked={form.visible} onChange={(e) => set('visible', e.target.checked)} /> {t('activityForm.visible')}
          </label>
          <label>
            {t('activityForm.completion')}
            <select value={form.completion} onChange={(e) => set('completion', e.target.value as ActivityFormState['completion'])}>
              {completionOptions(type).map((c) => (
                <option key={c} value={c}>
                  {t(`completionRule.${c}`)}
                </option>
              ))}
            </select>
          </label>
        </fieldset>

        <div className="actions">
          <button type="submit" disabled={busy}>
            {t('activityForm.save')}
          </button>
          <Link className="button secondary" to={`/courses/${shortname}`}>
            {t('common.cancel')}
          </Link>
        </div>
      </form>
    </div>
  );
}
