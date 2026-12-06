import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, type CategoryView, type CourseSummary } from '../api';
import { dateInput, startOfDay } from '../admin-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { ErrorBox, useLoad } from '../ui';

/**
 * A new course, for the site administrator (REQ-CRS-01, REQ-CRS-02): names, category, dates and visibility. The
 * backend proposes the dates and enrols the creator as a teacher, as Moodle does (REQ-CRS-03).
 */
export default function NewCourse() {
  const { me } = useSession();
  const form = useLoad(async () => {
    const [categories, defaults] = await Promise.all([
      api.get<CategoryView[]>('/api/course/categories'),
      api.get<{ startdate: string; enddate: string | null }>('/api/course/courses/defaults'),
    ]);
    return { categories, defaults };
  }, []);

  if (!me?.siteAdmin) return <p className="alert warn">{t('users.forbidden')}</p>;
  if (!form.data) return form.error ? <LoadFailed title={t('newCourse.loadFailed')} error={form.error} /> : <p className="muted">{t('common.loading')}</p>;
  return <CourseForm categories={form.data.categories} defaults={form.data.defaults} />;
}

function CourseForm({ categories, defaults }: { categories: CategoryView[]; defaults: { startdate: string; enddate: string | null } }) {
  const navigate = useNavigate();
  const [fullname, setFullname] = useState('');
  const [shortname, setShortname] = useState('');
  const [idnumber, setIdnumber] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0] ? String(categories[0].id) : '');
  const [start, setStart] = useState(dateInput(defaults.startdate));
  const [end, setEnd] = useState(dateInput(defaults.enddate));
  const [visible, setVisible] = useState(true);
  const [error, setError] = useState<unknown>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const course = await api.post<CourseSummary>('/api/course/courses', {
        fullname,
        shortname,
        idnumber,
        categoryId: categoryId ? Number(categoryId) : null,
        startdate: startOfDay(start),
        enddate: startOfDay(end),
        visible,
      });
      navigate(`/courses/${encodeURIComponent(course.shortname)}/participants`);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form className="settings-page admin-page" onSubmit={create}>
      <p className="crumbs">
        <Link to="/categories">{t('common.courseCategories')}</Link> / {t('newCourse.title')}
      </p>
      <h1>{t('newCourse.title')}</h1>
      <div className="card">
        <p className="muted">{t('newCourse.hint')}</p>
        <ErrorBox error={error} />
        <label>
          {t('newCourse.fullname')}
          <input value={fullname} onChange={(e) => setFullname(e.target.value)} maxLength={1333} required />
        </label>
        <label>
          {t('newCourse.shortname')}
          <input value={shortname} onChange={(e) => setShortname(e.target.value)} maxLength={255} required />
        </label>
        <label>
          {t('newCourse.idnumber')}
          <input value={idnumber} onChange={(e) => setIdnumber(e.target.value)} maxLength={100} />
        </label>
        <label>
          {t('newCourse.category')}
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {'— '.repeat(Math.max(0, c.depth - 1))}
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('newCourse.start')}
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
        </label>
        <label>
          {t('newCourse.end')}
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="inline">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> {t('newCourse.visible')}
        </label>
        <button type="submit">{t('newCourse.create')}</button>
      </div>
    </form>
  );
}
