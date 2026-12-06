import { Link, useNavigate } from 'react-router-dom';
import { api, type CategoryView, type CourseSummary } from '../api';
import { CourseForm } from '../components/course-form';
import { newCourseForm } from '../course-form';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { useLoad } from '../ui';

/**
 * A new course, for the site administrator (REQ-CRS-01, -02, -12..15): Moodle's course settings form, with the
 * dates the backend proposes. The backend enrols the creator as a teacher, as Moodle does (REQ-CRS-03).
 */
export default function NewCourse() {
  const { me } = useSession();
  const navigate = useNavigate();
  const form = useLoad(async () => {
    const [categories, defaults] = await Promise.all([
      api.get<CategoryView[]>('/api/course/categories'),
      api.get<{ startdate: string; enddate: string | null }>('/api/course/courses/defaults'),
    ]);
    return { categories, defaults };
  }, []);

  if (!me?.siteAdmin) return <p className="alert warn">{t('users.forbidden')}</p>;
  if (!form.data) return form.error ? <LoadFailed title={t('newCourse.loadFailed')} error={form.error} /> : <p className="muted">{t('common.loading')}</p>;
  const { categories, defaults } = form.data;
  return (
    <div className="admin-page course-form-page">
      <p className="crumbs">
        <Link to="/categories">{t('common.courseCategories')}</Link> / {t('newCourse.title')}
      </p>
      <h1>{t('newCourse.title')}</h1>
      <p className="muted">{t('newCourse.hint')}</p>
      <CourseForm
        initial={newCourseForm(defaults, categories[0] ? String(categories[0].id) : '')}
        categories={categories}
        isNew
        submitLabel={t('newCourse.create')}
        onSubmit={async (body) => {
          const course = await api.post<CourseSummary>('/api/course/courses', body);
          navigate(`/courses/${encodeURIComponent(course.shortname)}/participants`);
        }}
      />
    </div>
  );
}
