import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type GradeCategory, type GradeItemInfo, type GraderReport } from '../api';
import { CAN, courseAccess, has } from '../capabilities';
import { courseColor } from '../course-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ErrorBox, Notice, useLoad } from '../ui';

const AGGREGATIONS = ['WEIGHTED_MEAN', 'MEAN', 'MEDIAN', 'MIN', 'MAX'] as const;

/**
 * The gradebook setup (REQ-GRD-01..05): grade categories and how they total, grade items with their maximum, pass
 * mark and weight, manual items, and grades or flags of one student. Moodle's "Gradebook setup" and single view.
 */
export default function Gradebook() {
  const { shortname = '' } = useParams();
  const c = encodeURIComponent(shortname);
  const page = useLoad(async () => {
    const [access, categories, items, report] = await Promise.all([
      courseAccess(shortname),
      api.get<GradeCategory[]>(`/api/grading/courses/${c}/categories`),
      api.get<GradeItemInfo[]>(`/api/grading/courses/${c}/items`),
      api.get<GraderReport>(`/api/grading/courses/${c}/report`),
    ]);
    return { access, categories, items, report };
  }, [shortname]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  if (!page.data) return page.error ? <LoadFailed title={t('gradebook.loadFailed')} error={page.error} /> : <p className="muted">{t('common.loading')}</p>;
  const { access, categories, items, report } = page.data;
  const manage = has(access, CAN.manageGrades);
  const edit = has(access, CAN.editGrades);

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

  const categoryName = (id: number) => {
    const category = categories.find((x) => x.id === id);
    return !category || category.parentId === null ? t('gradebook.courseTotal') : category.fullname;
  };
  const gradable = items.filter((i) => i.type === 'ACTIVITY' || i.type === 'MANUAL');
  return (
    <div className={`c${courseColor(shortname)} admin-page`}>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / <Link to={`/courses/${shortname}/grades`}>{t('common.grades')}</Link> /{' '}
        {t('gradebook.title')}
      </p>
      <h1>{t('gradebook.title')}</h1>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />

      <Section title={t('gradebook.categories')}>
        <div className="scroll" role="region" aria-label={t('gradebook.categories')} tabIndex={0}>
          <table className="admin-table" data-testid="grade-categories">
            <thead>
              <tr>
                <th scope="col">{t('gradebook.name')}</th>
                <th scope="col">{t('gradebook.aggregation')}</th>
                <th scope="col">{t('gradebook.onlyGraded')}</th>
                <th scope="col">{t('gradebook.dropLow')}</th>
                <th scope="col">{t('gradebook.keepHigh')}</th>
                {manage && <th scope="col" aria-label={t('common.save')} />}
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <CategoryRow
                  key={cat.id}
                  category={cat}
                  manage={manage}
                  onSave={(body) => act(() => api.put(`/api/grading/courses/${c}/categories/${cat.id}`, body), t('gradebook.categorySaved'))}
                />
              ))}
            </tbody>
          </table>
        </div>
        {manage && (
          <NewCategory categories={categories} onAdd={(body) => act(() => api.post(`/api/grading/courses/${c}/categories`, body), t('gradebook.categoryAdded'))} />
        )}
      </Section>

      <Section title={t('gradebook.items')}>
        <div className="scroll" role="region" aria-label={t('gradebook.items')} tabIndex={0}>
          <table className="admin-table" data-testid="grade-items">
            <thead>
              <tr>
                <th scope="col">{t('gradebook.name')}</th>
                <th scope="col">{t('gradebook.category')}</th>
                <th scope="col">{t('gradebook.max')}</th>
                <th scope="col">{t('gradebook.pass')}</th>
                <th scope="col">{t('gradebook.weight')}</th>
                <th scope="col">{t('gradebook.hidden')}</th>
                <th scope="col">{t('gradebook.locked')}</th>
                {manage && <th scope="col" aria-label={t('common.save')} />}
              </tr>
            </thead>
            <tbody>
              {gradable.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  category={categoryName(item.categoryId)}
                  manage={manage}
                  onSave={(body) => act(() => api.put(`/api/grading/items/${item.id}`, body), t('gradebook.itemSaved'))}
                />
              ))}
            </tbody>
          </table>
        </div>
        {manage && <NewItem categories={categories} onAdd={(body) => act(() => api.post(`/api/grading/courses/${c}/items`, body), t('gradebook.itemAdded'))} />}
      </Section>

      {edit && gradable.length > 0 && report.students.length > 0 && (
        <OneGrade
          items={gradable}
          students={report.students.map((s) => ({ username: s.username, fullName: s.fullName }))}
          onSave={(item, username, grade, flags) =>
            act(async () => {
              const base = `/api/grading/items/${item.id}/grades/${encodeURIComponent(username)}`;
              if (item.type === 'MANUAL' && grade !== '') await api.put(base, { grade: Number(grade) });
              await api.put(`${base}/flags`, flags);
            }, t('gradebook.gradeSaved'))
          }
        />
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card admin-form" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function CategoryRow({ category, manage, onSave }: { category: GradeCategory; manage: boolean; onSave: (body: object) => void }) {
  const [form, setForm] = useState({
    aggregation: category.aggregation,
    aggregateOnlyGraded: category.aggregateOnlyGraded,
    dropLow: category.dropLow,
    keepHigh: category.keepHigh,
  });
  const name = category.parentId === null ? t('gradebook.courseTotal') : category.fullname;
  return (
    <tr data-testid={`grade-category-${category.id}`}>
      <th scope="row">{name}</th>
      <td>
        <select aria-label={t('gradebook.aggregation')} value={form.aggregation} disabled={!manage} onChange={(e) => setForm({ ...form, aggregation: e.target.value })}>
          {AGGREGATIONS.map((a) => (
            <option key={a} value={a}>
              {t(`aggregation.${a}`)}
            </option>
          ))}
        </select>
      </td>
      <td>
        <input
          type="checkbox"
          aria-label={t('gradebook.onlyGraded')}
          checked={form.aggregateOnlyGraded}
          disabled={!manage}
          onChange={(e) => setForm({ ...form, aggregateOnlyGraded: e.target.checked })}
        />
      </td>
      <td>
        <input type="number" min={0} aria-label={t('gradebook.dropLow')} value={form.dropLow} disabled={!manage} onChange={(e) => setForm({ ...form, dropLow: Number(e.target.value) })} />
      </td>
      <td>
        <input type="number" min={0} aria-label={t('gradebook.keepHigh')} value={form.keepHigh} disabled={!manage} onChange={(e) => setForm({ ...form, keepHigh: Number(e.target.value) })} />
      </td>
      {manage && (
        <td>
          <button type="button" className="secondary small" onClick={() => onSave(form)}>
            {t('common.save')}
          </button>
        </td>
      )}
    </tr>
  );
}

function ItemRow({ item, category, manage, onSave }: { item: GradeItemInfo; category: string; manage: boolean; onSave: (body: object) => void }) {
  const [form, setForm] = useState({
    name: item.name,
    gradeMax: String(item.gradeMax),
    gradePass: item.gradePass === null ? '' : String(item.gradePass),
    weight: String(item.weight),
    hidden: item.hidden,
    locked: item.locked,
  });
  const activity = item.type === 'ACTIVITY';
  function save() {
    onSave({
      name: form.name,
      gradeMax: Number(form.gradeMax),
      gradePass: form.gradePass === '' ? 0 : Number(form.gradePass),
      weight: Number(form.weight),
      hidden: form.hidden,
      locked: form.locked,
    });
  }
  return (
    <tr data-testid={`grade-item-${item.name}`}>
      <th scope="row">
        {activity || !manage ? item.name : <input aria-label={t('gradebook.name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
        <span className="muted">{activity ? t('gradebook.activity') : t('gradebook.manual')}</span>
      </th>
      <td>{category}</td>
      <td>
        <input type="number" step="any" aria-label={t('gradebook.max')} value={form.gradeMax} disabled={!manage || activity} onChange={(e) => setForm({ ...form, gradeMax: e.target.value })} />
      </td>
      <td>
        <input type="number" step="any" aria-label={t('gradebook.pass')} value={form.gradePass} disabled={!manage || activity} onChange={(e) => setForm({ ...form, gradePass: e.target.value })} />
      </td>
      <td>
        <input type="number" step="any" min={0} aria-label={t('gradebook.weight')} value={form.weight} disabled={!manage} onChange={(e) => setForm({ ...form, weight: e.target.value })} />
      </td>
      <td>
        <input type="checkbox" aria-label={t('gradebook.hidden')} checked={form.hidden} disabled={!manage} onChange={(e) => setForm({ ...form, hidden: e.target.checked })} />
      </td>
      <td>
        <input type="checkbox" aria-label={t('gradebook.locked')} checked={form.locked} disabled={!manage} onChange={(e) => setForm({ ...form, locked: e.target.checked })} />
      </td>
      {manage && (
        <td>
          <button type="button" className="secondary small" onClick={save}>
            {t('common.save')}
          </button>
        </td>
      )}
    </tr>
  );
}

function CategorySelect({ categories, value, onChange }: { categories: GradeCategory[]; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      {t('gradebook.category')}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {categories.map((cat) => (
          <option key={cat.id} value={cat.id}>
            {cat.parentId === null ? t('gradebook.courseTotal') : cat.fullname}
          </option>
        ))}
      </select>
    </label>
  );
}

function NewCategory({ categories, onAdd }: { categories: GradeCategory[]; onAdd: (body: object) => void }) {
  const [name, setName] = useState('');
  const [parent, setParent] = useState(String(categories[0]?.id ?? ''));
  const [aggregation, setAggregation] = useState<string>('WEIGHTED_MEAN');
  function submit(e: FormEvent) {
    e.preventDefault();
    onAdd({ fullname: name, parentId: parent ? Number(parent) : null, aggregation });
    setName('');
  }
  return (
    <form className="admin-row" onSubmit={submit} aria-label={t('gradebook.addCategory')}>
      <label>
        {t('gradebook.newCategory')}
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <CategorySelect categories={categories} value={parent} onChange={setParent} />
      <label>
        {t('gradebook.aggregation')}
        <select value={aggregation} onChange={(e) => setAggregation(e.target.value)}>
          {AGGREGATIONS.map((a) => (
            <option key={a} value={a}>
              {t(`aggregation.${a}`)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit">{t('gradebook.addCategory')}</button>
    </form>
  );
}

function NewItem({ categories, onAdd }: { categories: GradeCategory[]; onAdd: (body: object) => void }) {
  const [form, setForm] = useState({ name: '', gradeMax: '100', gradePass: '', weight: '1', category: String(categories[0]?.id ?? '') });
  function submit(e: FormEvent) {
    e.preventDefault();
    onAdd({
      name: form.name,
      gradeMin: 0,
      gradeMax: Number(form.gradeMax),
      gradePass: form.gradePass === '' ? null : Number(form.gradePass),
      weight: Number(form.weight),
      categoryId: form.category ? Number(form.category) : null,
    });
    setForm({ ...form, name: '' });
  }
  return (
    <form className="admin-row" onSubmit={submit} aria-label={t('gradebook.addItem')}>
      <label>
        {t('gradebook.newItem')}
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </label>
      <label>
        {t('gradebook.max')}
        <input type="number" step="any" min={0} value={form.gradeMax} onChange={(e) => setForm({ ...form, gradeMax: e.target.value })} required />
      </label>
      <label>
        {t('gradebook.pass')}
        <input type="number" step="any" min={0} value={form.gradePass} onChange={(e) => setForm({ ...form, gradePass: e.target.value })} />
      </label>
      <label>
        {t('gradebook.weight')}
        <input type="number" step="any" min={0} value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} />
      </label>
      <CategorySelect categories={categories} value={form.category} onChange={(category) => setForm({ ...form, category })} />
      <button type="submit">{t('gradebook.addItem')}</button>
    </form>
  );
}

/** One student's grade in one item: the number for a manual item, and the hidden and locked flags for any item. */
function OneGrade({
  items,
  students,
  onSave,
}: {
  items: GradeItemInfo[];
  students: { username: string; fullName: string }[];
  onSave: (item: GradeItemInfo, username: string, grade: string, flags: { hidden: boolean; locked: boolean }) => void;
}) {
  const [itemId, setItemId] = useState(String(items[0].id));
  const [username, setUsername] = useState(students[0].username);
  const [grade, setGrade] = useState('');
  const [hidden, setHidden] = useState(false);
  const [locked, setLocked] = useState(false);
  const item = items.find((i) => String(i.id) === itemId) ?? items[0];
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave(item, username, grade, { hidden, locked });
  }
  return (
    <form className="card admin-form" onSubmit={submit} aria-labelledby="one-grade-title">
      <h2 id="one-grade-title">{t('gradebook.oneGrade')}</h2>
      <p className="muted">{t('gradebook.oneGradeHint')}</p>
      <div className="admin-row">
        <label>
          {t('gradebook.item')}
          <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('common.student')}
          <select value={username} onChange={(e) => setUsername(e.target.value)}>
            {students.map((s) => (
              <option key={s.username} value={s.username}>
                {s.fullName}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('common.grade')}
          <input type="number" step="any" value={grade} disabled={item.type !== 'MANUAL'} onChange={(e) => setGrade(e.target.value)} />
        </label>
      </div>
      <label className="inline">
        <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> {t('gradebook.hideGrade')}
      </label>
      <label className="inline">
        <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} /> {t('gradebook.lockGrade')}
      </label>
      <button type="submit">{t('gradebook.saveGrade')}</button>
    </form>
  );
}
