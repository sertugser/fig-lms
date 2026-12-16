import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, type CurriculumEditorView, type CurriculumEntry } from '../api';
import { Badge } from '../components/badge';
import { courseColor } from '../course-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ErrorBox, Loading, Notice, useLoad } from '../ui';

const PATH = '/api/planning/curriculum';
type Offered = CurriculumEntry['offered'];

/**
 * REQ-PLN-16: the curriculum the study planner works on. Everyone may read it; the site administrator and advisors
 * add courses and change credits, the terms a course is taught in, its difficulty and its prerequisites.
 */
export default function CurriculumEditor() {
  const { data, error, reload } = useLoad(() => api.get<CurriculumEditorView>(PATH), []);
  const [editing, setEditing] = useState<string | null>(null);
  /** The error of the last change and where it belongs: 'add', a course code (its edit form) or 'table'. */
  const [actionError, setActionError] = useState<{ where: string; error: unknown } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Changes after each added course, so the add form starts empty again. */
  const [added, setAdded] = useState(0);
  if (!data) return error ? <LoadFailed title={t('curriculum.loadFailed')} error={error} /> : <Loading />;

  async function act(where: string, send: () => Promise<unknown>, done: string) {
    setActionError(null);
    setNotice(null);
    try {
      await send();
      setEditing(null);
      if (where === 'add') setAdded((n) => n + 1);
      setNotice(done);
      reload();
    } catch (error) {
      setActionError({ where, error });
    }
  }

  return (
    <>
      <h1>{t('curriculum.title')}</h1>
      <p className="muted">
        {t('curriculum.lead', { n: data.courses.length, credits: data.totalCredits })} <Link to="/plan">{t(data.canEdit ? 'curriculum.toPlans' : 'curriculum.toPlan')}</Link>
      </p>
      {notice && <Notice>{notice}</Notice>}
      {actionError?.where === 'table' && <ErrorBox error={actionError.error} />}
      {data.canEdit && (
        <details className="card curriculum-add">
          <summary>{t('curriculum.add')}</summary>
          <CourseForm
            key={added}
            courses={data.courses}
            creditLimit={data.creditLimit}
            error={actionError?.where === 'add' ? actionError.error : null}
            onSubmit={(body) => act('add', () => api.post(PATH, body), t('curriculum.added', { code: body.code.toUpperCase() }))}
          />
        </details>
      )}
      <div className="scroll curriculum" role="region" aria-label={t('curriculum.title')} tabIndex={0}>
        <table data-testid="curriculum-editor">
          <thead>
            <tr>
              <th scope="col">{t('plan.col.code')}</th>
              <th scope="col">{t('plan.col.course')}</th>
              <th scope="col">{t('plan.col.credits')}</th>
              <th scope="col">{t('plan.col.offered')}</th>
              <th scope="col">{t('curriculum.difficulty')}</th>
              <th scope="col">{t('plan.col.prerequisites')}</th>
              {data.canEdit && <th scope="col">{t('curriculum.actions')}</th>}
            </tr>
          </thead>
          <tbody>
            {data.courses.map((c) =>
              editing === c.code ? (
                <tr key={c.code} className={`c${courseColor(c.code)}`}>
                  <td colSpan={7}>
                    <CourseForm
                      course={c}
                      courses={data.courses}
                      creditLimit={data.creditLimit}
                      error={actionError?.where === c.code ? actionError.error : null}
                      onCancel={() => {
                        setEditing(null);
                        setActionError(null);
                      }}
                      onSubmit={(body) => act(c.code, () => api.put(`${PATH}/${c.code}`, body), t('curriculum.changed', { code: c.code }))}
                    />
                  </td>
                </tr>
              ) : (
                <tr key={c.code} className={`c${courseColor(c.code)}`}>
                  <th scope="row">{c.code}</th>
                  <td>
                    {c.title} {c.linked && <Badge>{t('curriculum.linked')}</Badge>}
                  </td>
                  <td data-label={t('plan.col.credits')}>{c.credits}</td>
                  <td className="tight" data-label={t('plan.col.offered')}>
                    {t(`plan.offered.${c.offered}`)}
                  </td>
                  <td className="tight" data-label={t('curriculum.difficulty')}>{t(`curriculum.difficulty.${c.difficulty}` as 'curriculum.difficulty.1')}</td>
                  <td data-label={t('plan.col.prerequisites')}>
                    {c.prerequisites.length > 0 ? c.prerequisites.join(', ') : t('plan.noPrerequisites')}
                  </td>
                  {data.canEdit && (
                    <td className="tight">
                      <div className="curriculum-actions">
                      <button type="button" className="secondary small" onClick={() => setEditing(c.code)}>
                        {t('curriculum.edit')}
                      </button>
                      <button
                        type="button"
                        className="quiet small"
                        disabled={c.linked || c.requiredBy.length > 0}
                        title={
                          c.linked
                            ? t('curriculum.cannotDeleteLinked')
                            : c.requiredBy.length > 0
                              ? t('curriculum.cannotDeleteNeeded', { list: c.requiredBy.join(', ') })
                              : undefined
                        }
                        onClick={() => {
                          if (window.confirm(t('curriculum.confirmDelete', { code: c.code }))) {
                            act('table', () => api.delete(`${PATH}/${c.code}`), t('curriculum.deleted', { code: c.code }));
                          }
                        }}
                      >
                        {t('curriculum.delete')}
                      </button>
                      </div>
                    </td>
                  )}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

interface CourseBody {
  code: string;
  title: string;
  credits: number;
  offered: Offered;
  difficulty: number;
  prerequisites: string[];
}

/** Adds a course (no {@code course}) or changes one; the backend checks codes, limits and prerequisite cycles. */
function CourseForm({
  course,
  courses,
  creditLimit,
  error,
  onSubmit,
  onCancel,
}: {
  course?: CurriculumEntry;
  courses: CurriculumEntry[];
  creditLimit: number;
  error: unknown;
  onSubmit: (body: CourseBody) => void;
  onCancel?: () => void;
}) {
  const [code, setCode] = useState(course?.code ?? '');
  const [title, setTitle] = useState(course?.title ?? '');
  const [credits, setCredits] = useState(String(course?.credits ?? 5));
  const [offered, setOffered] = useState<Offered>(course?.offered ?? 'BOTH');
  const [difficulty, setDifficulty] = useState(course?.difficulty ?? 2);
  const [prerequisites, setPrerequisites] = useState<string[]>(course?.prerequisites ?? []);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit({ code, title, credits: Number(credits), offered, difficulty, prerequisites });
  }
  const toggle = (c: string) => setPrerequisites((list) => (list.includes(c) ? list.filter((p) => p !== c) : [...list, c]));

  return (
    <form className="curriculum-form" onSubmit={submit}>
      {course && <h3>{t('curriculum.editing', { code: course.code })}</h3>}
      <ErrorBox error={error} />
      <div className="curriculum-form-fields">
        {!course && (
          <label>
            {t('plan.col.code')}
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="CS330" required maxLength={20} />
          </label>
        )}
        <label>
          {t('plan.col.course')}
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={255} />
        </label>
        <label>
          {t('plan.col.credits')}
          <input type="number" min={1} max={creditLimit} value={credits} onChange={(e) => setCredits(e.target.value)} required />
        </label>
        <label>
          {t('plan.col.offered')}
          <select value={offered} onChange={(e) => setOffered(e.target.value as Offered)}>
            {(['FALL', 'SPRING', 'BOTH'] as const).map((o) => (
              <option key={o} value={o}>
                {t(`plan.offered.${o}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('curriculum.difficulty')}
          <select value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}>
            {[1, 2, 3].map((d) => (
              <option key={d} value={d}>
                {t(`curriculum.difficulty.${d}` as 'curriculum.difficulty.1')}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="curriculum-prerequisites">
        <legend>{t('plan.col.prerequisites')}</legend>
        {courses
          .filter((c) => c.code !== course?.code)
          .map((c) => (
            <label key={c.code} className="inline">
              <input type="checkbox" checked={prerequisites.includes(c.code)} onChange={() => toggle(c.code)} /> {c.code}
            </label>
          ))}
      </fieldset>
      <div className="curriculum-form-actions">
        <button type="submit">{course ? t('common.save') : t('curriculum.addButton')}</button>
        {onCancel && (
          <button type="button" className="secondary" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        )}
      </div>
    </form>
  );
}
