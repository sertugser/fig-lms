import { useState, type FormEvent, type ReactNode } from 'react';
import type { CategoryView, CourseFormat, GroupMode } from '../api';
import { courseBody, ROLES, type CourseFormState } from '../course-form';
import { t } from '../i18n';
import { ErrorBox } from '../ui';

/**
 * Moodle's course settings form, grouped as Moodle groups it: general, description, course format, appearance,
 * completion tracking, groups, role renaming and tags. The same form adds a course and changes one.
 */
export function CourseForm({
  initial,
  categories,
  isNew,
  submitLabel,
  onSubmit,
}: {
  initial: CourseFormState;
  categories: CategoryView[];
  isNew: boolean;
  submitLabel: string;
  onSubmit: (body: ReturnType<typeof courseBody>) => Promise<void>;
}) {
  const [f, setForm] = useState(initial);
  const [error, setError] = useState<unknown>(null);
  const set = <K extends keyof CourseFormState>(key: K, value: CourseFormState[K]) => setForm((x) => ({ ...x, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onSubmit(courseBody(f, isNew));
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form className="course-form" onSubmit={submit}>
      <ErrorBox error={error} />
      <Group title={t('courseForm.general')}>
        <Field label={t('newCourse.fullname')} required>
          <input value={f.fullname} onChange={(e) => set('fullname', e.target.value)} maxLength={1333} required />
        </Field>
        <Field label={t('newCourse.shortname')} required help={t('courseForm.shortnameHelp')}>
          <input value={f.shortname} onChange={(e) => set('shortname', e.target.value)} maxLength={255} required />
        </Field>
        <Field label={t('newCourse.category')} required>
          <select value={f.categoryId} onChange={(e) => set('categoryId', e.target.value)} required>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {'— '.repeat(Math.max(0, c.depth - 1))}
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('courseForm.visibility')}>
          <select value={f.visible ? 'show' : 'hide'} onChange={(e) => set('visible', e.target.value === 'show')}>
            <option value="show">{t('courseForm.show')}</option>
            <option value="hide">{t('courseForm.hide')}</option>
          </select>
        </Field>
        <Field label={t('newCourse.start')} required help={t('courseForm.startHelp')}>
          <input type="datetime-local" value={f.start} onChange={(e) => set('start', e.target.value)} required />
        </Field>
        <div className="date-row">
          <label className="inline">
            <input type="checkbox" checked={f.endOn} onChange={(e) => set('endOn', e.target.checked)} /> {t('courseForm.end')}
          </label>
          <input type="datetime-local" aria-label={t('courseForm.end')} value={f.end} disabled={!f.endOn} onChange={(e) => set('end', e.target.value)} />
        </div>
        <Field label={t('newCourse.idnumber')} help={t('courseForm.idnumberHelp')}>
          <input value={f.idnumber} onChange={(e) => set('idnumber', e.target.value)} maxLength={100} />
        </Field>
      </Group>

      <Group title={t('courseForm.description')}>
        <Field label={t('courseForm.summary')}>
          <textarea rows={4} value={f.summary} onChange={(e) => set('summary', e.target.value)} maxLength={20000} />
        </Field>
      </Group>

      <Group title={t('courseForm.format')}>
        <Field label={t('courseForm.formatLabel')}>
          <select value={f.format} onChange={(e) => set('format', e.target.value as CourseFormat)}>
            <option value="TOPICS">{t('courseForm.topics')}</option>
            <option value="WEEKS">{t('courseForm.weeks')}</option>
          </select>
        </Field>
        {isNew && (
          <Field label={t('courseForm.numSections')} help={t('courseForm.numSectionsHelp')}>
            <input type="number" min={0} max={52} value={f.numSections} onChange={(e) => set('numSections', Number(e.target.value))} />
          </Field>
        )}
      </Group>

      <Group title={t('courseForm.appearance')}>
        <Field label={t('courseForm.lang')} help={t('courseForm.langHelp')}>
          <select value={f.lang} onChange={(e) => set('lang', e.target.value as CourseFormState['lang'])}>
            <option value="">{t('courseForm.langNone')}</option>
            <option value="en">English</option>
            <option value="tr">Türkçe</option>
          </select>
        </Field>
        <Field label={t('courseForm.newsItems')}>
          <select value={f.newsItems} onChange={(e) => set('newsItems', Number(e.target.value))}>
            {Array.from({ length: 11 }, (_, n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
        <YesNo label={t('courseForm.showGrades')} value={f.showGrades} onChange={(v) => set('showGrades', v)} />
        <YesNo label={t('courseForm.showActivityDates')} value={f.showActivityDates} onChange={(v) => set('showActivityDates', v)} />
      </Group>

      <Group title={t('courseForm.completion')}>
        <YesNo label={t('courseForm.enableCompletion')} value={f.enableCompletion} onChange={(v) => set('enableCompletion', v)} help={t('courseForm.completionHelp')} />
      </Group>

      <Group title={t('courseForm.groups')}>
        <Field label={t('courseForm.groupMode')} help={t('courseForm.groupModeHelp')}>
          <select value={f.groupMode} onChange={(e) => set('groupMode', e.target.value as GroupMode)}>
            <option value="NONE">{t('groupMode.NONE')}</option>
            <option value="SEPARATE">{t('groupMode.SEPARATE')}</option>
            <option value="VISIBLE">{t('groupMode.VISIBLE')}</option>
          </select>
        </Field>
      </Group>

      <Group title={t('courseForm.roleRenaming')}>
        <p className="muted">{t('courseForm.roleRenamingHelp')}</p>
        {ROLES.map((role) => (
          <Field key={role} label={t('courseForm.roleName', { role: t(`role.${role}`) })}>
            <input value={f.roleNames[role]} onChange={(e) => set('roleNames', { ...f.roleNames, [role]: e.target.value })} maxLength={255} />
          </Field>
        ))}
      </Group>

      <Group title={t('courseForm.tags')}>
        <Field label={t('courseForm.tags')} help={t('courseForm.tagsHelp')}>
          <input value={f.tags} onChange={(e) => set('tags', e.target.value)} />
        </Field>
      </Group>

      <div className="actions">
        <button type="submit">{submitLabel}</button>
      </div>
    </form>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="card course-form-group">
      <legend>{title}</legend>
      {children}
    </fieldset>
  );
}

function Field({ label, required, help, children }: { label: string; required?: boolean; help?: string; children: ReactNode }) {
  return (
    <label>
      {label}
      {required && (
        <span className="required" title={t('courseForm.required')}>
          {' '}
          *
        </span>
      )}
      {children}
      {help && <span className="muted">{help}</span>}
    </label>
  );
}

function YesNo({ label, value, onChange, help }: { label: string; value: boolean; onChange: (v: boolean) => void; help?: string }) {
  return (
    <Field label={label} help={help}>
      <select value={value ? 'yes' : 'no'} onChange={(e) => onChange(e.target.value === 'yes')}>
        <option value="yes">{t('courseForm.yes')}</option>
        <option value="no">{t('courseForm.no')}</option>
      </select>
    </Field>
  );
}
