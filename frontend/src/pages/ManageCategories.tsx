import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, type CategoryView } from '../api';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { plural } from '../plural';
import { useSession } from '../session';
import { ErrorBox, Notice, useLoad } from '../ui';

/**
 * Course categories for the site administrator (REQ-CRS-04): add one, move one with everything below it, or delete
 * one and move its courses and subcategories elsewhere. Moodle's "Manage courses and categories".
 */
export default function ManageCategories() {
  const { me } = useSession();
  const page = useLoad(() => (me?.siteAdmin ? api.get<CategoryView[]>('/api/course/categories') : Promise.resolve([])), [me?.siteAdmin]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  if (!me?.siteAdmin) return <p className="alert warn">{t('users.forbidden')}</p>;
  if (!page.data) return page.error ? <LoadFailed title={t('categories.loadFailed')} error={page.error} /> : <p className="muted">{t('common.loading')}</p>;
  const categories = page.data;

  async function act(action: () => Promise<unknown>, done: string) {
    setNotice(null);
    setError(null);
    try {
      await action();
      setNotice(done);
      page.reload();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div className="admin-page">
      <p className="crumbs">
        <Link to="/categories">{t('common.courseCategories')}</Link> / {t('manageCategories.title')}
      </p>
      <h1>{t('manageCategories.title')}</h1>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      <NewCategory categories={categories} onAdd={(body, name) => act(() => api.post('/api/course/categories', body), t('manageCategories.added', { name }))} />
      <div className="scroll" role="region" aria-label={t('manageCategories.title')} tabIndex={0}>
        <table className="admin-table" data-testid="manage-categories">
          <thead>
            <tr>
              <th scope="col">{t('manageCategories.name')}</th>
              <th scope="col">{t('manageCategories.content')}</th>
              <th scope="col">{t('manageCategories.move')}</th>
              <th scope="col">{t('manageCategories.delete')}</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <CategoryRow
                key={c.id}
                category={c}
                categories={categories}
                onMove={(parentId) => act(() => api.put(`/api/course/categories/${c.id}/parent`, { parentId }), t('manageCategories.moved', { name: c.name }))}
                onDelete={(target) =>
                  act(() => api.delete(`/api/course/categories/${c.id}${target ? `?moveContentTo=${target}` : ''}`), t('manageCategories.deleted', { name: c.name }))
                }
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Every category but this one and the ones below it: where it, or its content, may go. */
const otherThan = (categories: CategoryView[], c: CategoryView) => categories.filter((x) => x.id !== c.id && !below(categories, x, c.id));

function below(categories: CategoryView[], x: CategoryView, ancestor: number): boolean {
  let parent = x.parentId;
  while (parent !== null) {
    if (parent === ancestor) return true;
    parent = categories.find((p) => p.id === parent)?.parentId ?? null;
  }
  return false;
}

const indent = (c: CategoryView) => `${'— '.repeat(Math.max(0, c.depth - 1))}${c.name}`;

function CategoryRow({
  category: c,
  categories,
  onMove,
  onDelete,
}: {
  category: CategoryView;
  categories: CategoryView[];
  onMove: (parentId: number | null) => void;
  onDelete: (target: string) => void;
}) {
  const targets = otherThan(categories, c);
  const [parent, setParent] = useState(c.parentId === null ? '' : String(c.parentId));
  const [target, setTarget] = useState(targets[0] ? String(targets[0].id) : '');
  const children = categories.filter((x) => x.parentId === c.id).length;
  return (
    <tr data-testid={`manage-category-${c.name}`}>
      <th scope="row">{indent(c)}</th>
      <td>
        {plural(c.courses.length, 'course')}
        {children > 0 && ` · ${t('manageCategories.subcategories', { n: children })}`}
      </td>
      <td>
        <div className="inline-form">
          <select aria-label={t('manageCategories.newParent', { name: c.name })} value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">{t('manageCategories.top')}</option>
            {targets.map((x) => (
              <option key={x.id} value={x.id}>
                {indent(x)}
              </option>
            ))}
          </select>
          <button type="button" className="secondary small" onClick={() => onMove(parent ? Number(parent) : null)}>
            {t('manageCategories.move')}
          </button>
        </div>
      </td>
      <td>
        <div className="inline-form">
          {(c.courses.length > 0 || children > 0) && (
            <select aria-label={t('manageCategories.moveContentTo', { name: c.name })} value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map((x) => (
                <option key={x.id} value={x.id}>
                  {indent(x)}
                </option>
              ))}
            </select>
          )}
          <button type="button" className="quiet small danger" onClick={() => onDelete(c.courses.length > 0 || children > 0 ? target : '')}>
            {t('manageCategories.delete')}
          </button>
        </div>
      </td>
    </tr>
  );
}

function NewCategory({ categories, onAdd }: { categories: CategoryView[]; onAdd: (body: object, name: string) => void }) {
  const [name, setName] = useState('');
  const [idnumber, setIdnumber] = useState('');
  const [parent, setParent] = useState('');
  const [visible, setVisible] = useState(true);
  function submit(e: FormEvent) {
    e.preventDefault();
    onAdd({ name, idnumber, parentId: parent ? Number(parent) : null, visible }, name);
    setName('');
    setIdnumber('');
  }
  return (
    <form className="card admin-form" onSubmit={submit} aria-labelledby="new-category-title">
      <h2 id="new-category-title">{t('manageCategories.add')}</h2>
      <div className="admin-row">
        <label>
          {t('manageCategories.name')}
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          {t('newCourse.idnumber')}
          <input value={idnumber} onChange={(e) => setIdnumber(e.target.value)} />
        </label>
        <label>
          {t('manageCategories.parent')}
          <select value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">{t('manageCategories.top')}</option>
            {categories.map((x) => (
              <option key={x.id} value={x.id}>
                {indent(x)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="inline">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> {t('manageCategories.visible')}
      </label>
      <button type="submit">{t('manageCategories.add')}</button>
    </form>
  );
}
