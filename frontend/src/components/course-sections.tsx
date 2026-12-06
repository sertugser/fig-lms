import { useState, type FormEvent } from 'react';
import { api, type Assignment, type CourseFormat, type Section } from '../api';
import { EmptyCalendarArt } from '../art';
import { groupByDue } from '../due';
import { t } from '../i18n';
import { bySection, sectionTitle } from '../section-view';
import { ErrorBox, Notice } from '../ui';
import { Badge } from './badge';
import { DueRow, NextUp } from './due-rows';

/**
 * The course page body (REQ-CRS-13): the next assignment due, then every section with its assignments, as Moodle's
 * course page. Staff with moodle/course:update rename, describe, hide, add and delete sections here.
 */
export function CourseSections({
  course,
  format,
  sections,
  assignments,
  showDates,
  canEdit,
  onChange,
}: {
  course: string;
  format: CourseFormat;
  sections: Section[];
  assignments: Assignment[];
  showDates: boolean;
  canEdit: boolean;
  onChange: () => void;
}) {
  const now = new Date();
  const next = groupByDue(assignments, now).next;
  const groups = bySection(assignments, sections);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const base = `/api/course/courses/${encodeURIComponent(course)}/sections`;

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

  const last = sections[sections.length - 1];
  return (
    <>
      <h2>{t('course.assignments')}</h2>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      {assignments.length === 0 ? (
        <section className="state">
          <EmptyCalendarArt />
          <p className="muted">{t('course.noAssignments')}</p>
        </section>
      ) : next ? (
        <NextUp assignment={next} now={now} showDates={showDates} />
      ) : (
        <p className="muted">{t('course.nothingAhead')}</p>
      )}
      <ol className="course-sections">
        {sections.map((s) => (
          <li key={s.section} className={s.visible ? 'course-section' : 'course-section is-hidden'} data-testid={`section-${s.section}`}>
            <div className="section-head">
              <h3>{sectionTitle(s, format)}</h3>
              {!s.visible && <Badge tone="warning">{t('section.hidden')}</Badge>}
            </div>
            {s.summary && <p className="section-summary">{s.summary}</p>}
            {(groups.get(s.section) ?? []).length > 0 && (
              <ul className="due-list">
                {(groups.get(s.section) ?? []).map((a) => (
                  <DueRow key={a.id} assignment={a} now={now} showDates={showDates} />
                ))}
              </ul>
            )}
            {canEdit && (
              <SectionTools
                section={s}
                title={sectionTitle(s, format)}
                onSave={(change, done) => act(() => api.put(`${base}/${s.section}`, change), done)}
              />
            )}
          </li>
        ))}
      </ol>
      {canEdit && (
        <div className="actions">
          <button type="button" className="secondary" onClick={() => act(() => api.post(base), t('section.added'))}>
            {t('section.add')}
          </button>
          {last && last.section > 0 && (
            <button type="button" className="quiet" onClick={() => act(() => api.delete(`${base}/${last.section}`), t('section.deleted'))}>
              {t('section.deleteLast', { name: sectionTitle(last, format) })}
            </button>
          )}
        </div>
      )}
    </>
  );
}

function SectionTools({
  section: s,
  title,
  onSave,
}: {
  section: Section;
  title: string;
  onSave: (change: { name?: string; summary?: string; visible?: boolean }, done: string) => void;
}) {
  const [name, setName] = useState(s.name ?? '');
  const [summary, setSummary] = useState(s.summary);
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({ name, summary }, t('section.saved'));
  }
  return (
    <div className="section-tools">
      <details>
        <summary>{t('section.edit', { name: title })}</summary>
        <form onSubmit={submit}>
          <label>
            {t('section.name')}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} placeholder={title} />
          </label>
          <label>
            {t('section.summary')}
            <textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </label>
          <button type="submit" className="secondary small">
            {t('section.save')}
          </button>
        </form>
      </details>
      {s.section > 0 && (
        <button
          type="button"
          className="quiet small"
          onClick={() => onSave({ visible: !s.visible }, s.visible ? t('section.hiddenDone') : t('section.shownDone'))}
        >
          {s.visible ? t('section.hide') : t('section.show')}
        </button>
      )}
    </div>
  );
}
