import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../session';
import { api, type CategoryView } from '../api';
import { ArrowIcon, EmptyShelfArt } from '../art';
import { Badge } from '../components/badge';
import { courseColor } from '../course-view';
import { LoadFailed } from '../load-failed';
import { t } from '../i18n';
import { plural } from '../plural';
import { useLoad } from '../ui';

/**
 * The category view (REQ-CRS-04, REQ-CRS-10). With "browse all courses" off, a user sees the categories of the courses
 * they are enrolled in and only those courses; Moodle 5.3.1 shows nothing there (MDL-85503).
 */
export default function Categories() {
  const { me } = useSession();
  const [tag, setTag] = useState<string | null>(null);
  const { data, error } = useLoad(() => api.get<CategoryView[]>('/api/course/categories'), []);
  if (!data) {
    return error ? <LoadFailed title={t('categories.loadFailed')} error={error} /> : <CatalogueSkeleton />;
  }
  const byParent = new Map<number | null, CategoryView[]>();
  for (const c of data) {
    const key = data.some((p) => p.id === c.parentId) ? c.parentId : null;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  const tree = (parent: number | null) => {
    const Heading = parent === null ? 'h2' : 'h3';
    return (
      <ul className="catalogue">
        {(byParent.get(parent) ?? []).map((c) => (
          <li key={c.id} className="category" data-testid={`category-${c.name}`}>
            <div className="category-head">
              <Heading>{c.name}</Heading>
              {!c.visible && <Badge tone="warning">{t('categories.hidden')}</Badge>}
              {c.courses.length > 0 && <span className="muted">{plural(c.courses.length, 'course')}</span>}
            </div>
            {c.courses.length > 0 && <CourseTiles courses={tag ? c.courses.filter((x) => x.tags.includes(tag)) : c.courses} />}
            {byParent.has(c.id) && tree(c.id)}
          </li>
        ))}
      </ul>
    );
  };
  return (
    <>
      <div className="page-head">
        <h1>{t('common.courseCategories')}</h1>
        {me?.siteAdmin && (
          <div className="actions">
            <Link className="button secondary" to="/admin/categories">
              {t('manageCategories.title')}
            </Link>
            <Link className="button" to="/admin/courses/new">
              {t('newCourse.title')}
            </Link>
          </div>
        )}
      </div>
      {data.length === 0 ? (
        <section className="state">
          <EmptyShelfArt />
          <p>{t('categories.none')}</p>
        </section>
      ) : (
        <>
          <p className="muted">{t('categories.hint')}</p>
          <TagFilter tags={[...new Set(data.flatMap((c) => c.courses.flatMap((x) => x.tags)))].sort()} value={tag} onChange={setTag} />
          {tree(null)}
        </>
      )}
    </>
  );
}

/** One tile per course, in the colour it has everywhere. */
function CourseTiles({ courses }: { courses: CategoryView['courses'] }) {
  return (
    <ul className="course-tiles">
      {courses.map((course) => (
        <li key={course.shortname} className={`course-tile c${courseColor(course.shortname)}`}>
          <span className="tile-code">{course.shortname}</span>
          <Link to={`/courses/${course.shortname}`} className="stretched">
            {course.fullname}
          </Link>
          {course.tags.length > 0 && <span className="tile-tags">{course.tags.join(' · ')}</span>}
          <ArrowIcon />
        </li>
      ))}
    </ul>
  );
}

function CatalogueSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        {t('common.loading')}
      </p>
      <div aria-hidden="true">
        <span className="bone" />
        <ul className="course-tiles">
          {[0, 1, 2].map((i) => (
            <li key={i} className="course-tile blank">
              <span className="bone" />
              <span className="bone wide" />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** Course tags (REQ-CRS-15): choosing one shows only the courses that have it. */
function TagFilter({ tags, value, onChange }: { tags: string[]; value: string | null; onChange: (tag: string | null) => void }) {
  if (tags.length === 0) return null;
  return (
    <div className="tag-filter" role="group" aria-label={t('courseForm.tags')}>
      {tags.map((tag) => (
        <button key={tag} type="button" className={value === tag ? 'chip-button is-on' : 'chip-button'} aria-pressed={value === tag} onClick={() => onChange(value === tag ? null : tag)}>
          {tag}
        </button>
      ))}
    </div>
  );
}
