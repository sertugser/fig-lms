import { Link } from 'react-router-dom';
import { api, type CategoryView } from '../api';
import { Loading, useLoad } from '../ui';

/**
 * The category view (REQ-CRS-04, REQ-CRS-10). With "browse all courses" off, a user sees the categories of the courses
 * they are enrolled in and only those courses; Moodle 5.3.1 shows nothing there (MDL-85503).
 */
export default function Categories() {
  const { data, error } = useLoad(() => api.get<CategoryView[]>('/api/course/categories'), []);
  if (!data) return <Loading error={error} />;
  const byParent = new Map<number | null, CategoryView[]>();
  for (const c of data) {
    const key = data.some((p) => p.id === c.parentId) ? c.parentId : null;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  const tree = (parent: number | null) => (
    <ul className="tree">
      {(byParent.get(parent) ?? []).map((c) => (
        <li key={c.id} data-testid={`category-${c.name}`}>
          <strong>{c.name}</strong>
          {!c.visible && <span className="tag">hidden</span>}
          {c.courses.length > 0 && (
            <ul>
              {c.courses.map((course) => (
                <li key={course.shortname}>
                  <Link to={`/courses/${course.shortname}`}>{course.fullname}</Link>{' '}
                  <span className="muted">{course.shortname}</span>
                </li>
              ))}
            </ul>
          )}
          {byParent.has(c.id) && tree(c.id)}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <h1>Course categories</h1>
      {data.length === 0 ? <p>There are no courses you can see.</p> : tree(null)}
    </>
  );
}
