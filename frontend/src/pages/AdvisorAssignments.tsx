import { useMemo, useState } from 'react';
import { api, type AdvisorAssignee } from '../api';
import { advisorCandidates, advisorLoad, canHaveAdvisor, filterAssignees, fullName, type AdvisorFilter } from '../advisor-view';
import { toggled } from '../admin-view';
import { Badge } from '../components/badge';
import { dateTime } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { ErrorBox, Notice, useLoad } from '../ui';

/**
 * The site administrator's advisor screen (REQ-ADV-12): who advises whom, and choosing, changing or removing the
 * advisor of one or many students at once. A student's pending approval requests go to the new advisor.
 */
export default function AdvisorAssignments() {
  const { me } = useSession();
  const users = useLoad(
    () => (me?.siteAdmin ? api.get<AdvisorAssignee[]>('/api/advising/advisor-assignments') : Promise.resolve([])),
    [me?.siteAdmin],
  );
  const [filter, setFilter] = useState<AdvisorFilter>({ kind: 'all' });
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [advisor, setAdvisor] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const all = users.data ?? [];
  const shown = useMemo(() => filterAssignees(all, filter, query), [all, filter, query]);
  const candidates = useMemo(() => advisorCandidates(all, chosen), [all, chosen]);
  const load = useMemo(() => advisorLoad(all), [all]);

  if (!me?.siteAdmin) return <p className="alert warn">{t('advisors.forbidden')}</p>;
  if (!users.data) return users.error ? <LoadFailed title={t('advisors.loadFailed')} error={users.error} /> : <p className="muted">{t('common.loading')}</p>;

  const selectable = shown.filter(canHaveAdvisor).map((u) => u.username);
  const allShownChosen = selectable.length > 0 && selectable.every((u) => chosen.includes(u));

  async function save(advisorName: string | null, students: string[]) {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await api.put('/api/advising/advisor-assignments', { advisor: advisorName, students });
      const name = advisorName ? fullName(all.find((u) => u.username === advisorName) ?? { firstname: advisorName, lastname: '' }).trim() : '';
      setNotice(advisorName ? t('advisors.assigned', { n: students.length, advisor: name }) : t('advisors.removed', { n: students.length }));
      setChosen([]);
      setAdvisor('');
      users.reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-page advisor-page">
      <header className="page-head">
        <div>
          <h1>{t('advisors.title')}</h1>
          <p className="muted">{t('advisors.lead')}</p>
        </div>
      </header>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />

      <LoadTiles users={all} load={load} filter={filter} onFilter={setFilter} />

      <form
        className="card advisor-bar"
        aria-labelledby="advisor-bar-title"
        onSubmit={(e) => {
          e.preventDefault();
          if (advisor && chosen.length > 0) save(advisor, chosen);
        }}
      >
        <h2 id="advisor-bar-title">{t('advisors.change')}</h2>
        <p className="muted" aria-live="polite" data-testid="chosen-count">
          {chosen.length === 0 ? t('advisors.chooseFirst') : t('advisors.chosen', { n: chosen.length })}
        </p>
        <div className="inline-form">
          <label>
            {t('advisors.newAdvisor')}
            <select value={advisor} onChange={(e) => setAdvisor(e.target.value)} disabled={chosen.length === 0} data-testid="advisor-select">
              <option value="">{t('advisors.pick')}</option>
              {candidates.map((c) => (
                <option key={c.username} value={c.username}>
                  {fullName(c)} ({c.username}){c.adviseeCount > 0 ? ` · ${t('advisors.count', { n: c.adviseeCount })}` : ''}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy || !advisor || chosen.length === 0}>
            {t('advisors.assign')}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy || chosen.length === 0 || !chosen.some((c) => all.find((u) => u.username === c)?.advisor)}
            onClick={() => save(null, chosen)}
          >
            {t('advisors.remove')}
          </button>
          {chosen.length > 0 && (
            <button type="button" className="quiet" onClick={() => setChosen([])}>
              {t('advisors.clear')}
            </button>
          )}
        </div>
        <p className="muted small-print">{t('advisors.rules')}</p>
      </form>

      <div className="advisor-search">
        <label>
          {t('advisors.search')}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('advisors.searchHint')} />
        </label>
      </div>

      <div className="scroll" role="region" aria-labelledby="advisor-list" tabIndex={0}>
        <h2 id="advisor-list" className="sr-only">
          {t('advisors.listTitle')}
        </h2>
        <table className="admin-table" data-testid="advisor-table">
          <thead>
            <tr>
              <th scope="col">
                <input
                  type="checkbox"
                  aria-label={t('advisors.chooseAll')}
                  checked={allShownChosen}
                  disabled={selectable.length === 0}
                  onChange={() =>
                    setChosen((c) => (allShownChosen ? c.filter((u) => !selectable.includes(u)) : [...new Set([...c, ...selectable])]))
                  }
                />
              </th>
              <th scope="col">{t('users.username')}</th>
              <th scope="col">{t('users.name')}</th>
              <th scope="col">{t('advisors.advisor')}</th>
              <th scope="col">{t('advisors.since')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  {t('advisors.nobody')}
                </td>
              </tr>
            )}
            {shown.map((u) => (
              <AssigneeRow key={u.username} user={u} chosen={chosen.includes(u.username)} onToggle={() => setChosen((c) => toggled(c, u.username))} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AssigneeRow({ user: u, chosen, onToggle }: { user: AdvisorAssignee; chosen: boolean; onToggle: () => void }) {
  return (
    <tr data-testid={`advisee-${u.username}`} className={chosen ? 'is-chosen' : undefined}>
      <td>
        <input
          type="checkbox"
          aria-label={t('advisors.chooseOne', { name: fullName(u) })}
          checked={chosen}
          disabled={!canHaveAdvisor(u)}
          title={canHaveAdvisor(u) ? undefined : t('advisors.isAdvisor')}
          onChange={onToggle}
        />
      </td>
      <th scope="row">{u.username}</th>
      <td>
        {fullName(u)} {u.suspended && <Badge tone="danger">{t('users.suspended')}</Badge>}
      </td>
      <td data-testid={`advisor-of-${u.username}`}>
        <AdvisorCell user={u} />
      </td>
      <td className="muted">{assignedText(u)}</td>
    </tr>
  );
}

function AdvisorCell({ user: u }: { user: AdvisorAssignee }) {
  if (u.advisor) return <>{fullName(u.advisor)}</>;
  if (u.adviseeCount > 0) return <Badge tone="primary">{t('advisors.advisesN', { n: u.adviseeCount })}</Badge>;
  return <span className="muted">{t('advisors.none')}</span>;
}

function assignedText(u: AdvisorAssignee): string {
  if (u.assignedAt) return t('advisors.assignedOn', { date: dateTime(u.assignedAt), by: u.assignedBy ?? '–' });
  return u.advisor ? t('advisors.fromSample') : '';
}

/** The summary tiles; each one filters the list. */
function LoadTiles({
  users: all,
  load,
  filter,
  onFilter: setFilter,
}: {
  users: AdvisorAssignee[];
  load: { advisor: AdvisorAssignee; count: number }[];
  filter: AdvisorFilter;
  onFilter: (f: AdvisorFilter) => void;
}) {
  return (
        <section aria-labelledby="advisor-load" className="advisor-load">
          <h2 id="advisor-load" className="sr-only">
            {t('advisors.loadTitle')}
          </h2>
          <button
            type="button"
            className={filter.kind === 'all' ? 'advisor-tile is-on' : 'advisor-tile'}
            aria-pressed={filter.kind === 'all'}
            onClick={() => setFilter({ kind: 'all' })}
          >
            <b>{all.length}</b>
            <span>{t('advisors.everyone')}</span>
          </button>
          <button
            type="button"
            className={filter.kind === 'none' ? 'advisor-tile is-on' : 'advisor-tile'}
            aria-pressed={filter.kind === 'none'}
            onClick={() => setFilter({ kind: 'none' })}
            data-testid="filter-none"
          >
            <b>{all.filter((u) => !u.advisor && u.adviseeCount === 0).length}</b>
            <span>{t('advisors.withoutAdvisor')}</span>
          </button>
          {load.map(({ advisor: a, count }) => {
            const on = filter.kind === 'advisor' && filter.username === a.username;
            return (
              <button
                key={a.username}
                type="button"
                className={on ? 'advisor-tile is-on' : 'advisor-tile'}
                aria-pressed={on}
                onClick={() => setFilter({ kind: 'advisor', username: a.username })}
                data-testid={`load-${a.username}`}
              >
                <b>{count}</b>
                <span>{t('advisors.studentsOf', { name: fullName(a) })}</span>
              </button>
            );
          })}
        </section>
  );
}
