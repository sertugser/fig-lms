import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type CourseDetails, type Group, type Participant } from '../api';
import { CAN, courseAccess, has } from '../capabilities';
import { Badge } from '../components/badge';
import { courseColor } from '../course-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { toggled } from '../admin-view';
import { ErrorBox, Notice, useLoad } from '../ui';

/**
 * Groups of a course (REQ-CRS-14), Moodle's "Groups" page: add a group, rename or delete it, and choose its members
 * among the participants. The course's group mode is set in the course settings.
 */
export default function Groups() {
  const { shortname = '' } = useParams();
  const c = encodeURIComponent(shortname);
  const page = useLoad(async () => {
    const [access, details, groups, participants] = await Promise.all([
      courseAccess(shortname),
      api.get<CourseDetails>(`/api/course/courses/${c}`),
      api.get<Group[]>(`/api/course/courses/${c}/groups`),
      api.get<Participant[]>(`/api/course/courses/${c}/participants`),
    ]);
    return { access, details, groups, participants };
  }, [shortname]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  if (!page.data) return page.error ? <LoadFailed title={t('groups.loadFailed')} error={page.error} /> : <p className="muted">{t('common.loading')}</p>;
  const { access, details, groups, participants } = page.data;
  const manage = has(access, CAN.manageGroups);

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
    <div className={`c${courseColor(shortname)} admin-page`}>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / {t('groups.title')}
      </p>
      <h1>{t('groups.title')}</h1>
      <p className="muted">
        {t('groups.mode', { mode: t(`groupMode.${details.options.groupMode}`) })}{' '}
        {has(access, CAN.updateCourse) && <Link to={`/courses/${shortname}/settings`}>{t('course.settings')}</Link>}
      </p>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      {manage && <NewGroup onAdd={(name, description) => act(() => api.post(`/api/course/courses/${c}/groups`, { name, description }), t('groups.added', { name }))} />}
      {groups.length === 0 ? (
        <p className="muted">{t('groups.none')}</p>
      ) : (
        <ul className="group-list">
          {groups.map((g) => (
            <li key={g.id}>
              <GroupCard
                group={g}
                participants={participants}
                manage={manage}
                onSave={(body) => act(() => api.put(`/api/course/courses/${c}/groups/${g.id}`, body), t('groups.saved', { name: body.name }))}
                onMembers={(usernames) => act(() => api.put(`/api/course/courses/${c}/groups/${g.id}/members`, { usernames }), t('groups.membersSaved', { name: g.name }))}
                onDelete={() => act(() => api.delete(`/api/course/courses/${c}/groups/${g.id}`), t('groups.deleted', { name: g.name }))}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NewGroup({ onAdd }: { onAdd: (name: string, description: string) => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    onAdd(name, description);
    setName('');
    setDescription('');
  }
  return (
    <form className="card admin-form" onSubmit={submit} aria-labelledby="new-group-title">
      <h2 id="new-group-title">{t('groups.add')}</h2>
      <div className="admin-row">
        <label>
          {t('groups.name')}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={254} required />
        </label>
        <label>
          {t('groups.description')}
          <input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <button type="submit">{t('groups.add')}</button>
      </div>
    </form>
  );
}

function GroupCard({
  group: g,
  participants,
  manage,
  onSave,
  onMembers,
  onDelete,
}: {
  group: Group;
  participants: Participant[];
  manage: boolean;
  onSave: (body: { name: string; description: string }) => void;
  onMembers: (usernames: string[]) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(g.name);
  const [description, setDescription] = useState(g.description);
  const [members, setMembers] = useState(g.members.map((m) => m.username));
  return (
    <article className="card group-card" data-testid={`group-${g.name}`} aria-label={g.name}>
      <div className="approval-head">
        <h2>{g.name}</h2>
        <Badge>{t('groups.count', { n: g.members.length })}</Badge>
      </div>
      {g.description && <p className="muted">{g.description}</p>}
      {!manage ? (
        <p>{g.members.map((m) => m.fullName).join(', ') || t('groups.empty')}</p>
      ) : (
        <>
          <fieldset className="choice-list member-list">
            <legend>{t('groups.members')}</legend>
            {participants.map((p) => (
              <label key={p.username} className="inline">
                <input type="checkbox" checked={members.includes(p.username)} onChange={() => setMembers((list) => toggled(list, p.username))} />{' '}
                {p.fullName} <span className="muted">{p.username}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="secondary" onClick={() => onMembers(members)}>
            {t('groups.saveMembers')}
          </button>
          <details>
            <summary>{t('groups.edit')}</summary>
            <div className="admin-row">
              <label>
                {t('groups.name')}
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={254} required />
              </label>
              <label>
                {t('groups.description')}
                <input value={description} onChange={(e) => setDescription(e.target.value)} />
              </label>
              <button type="button" className="secondary" onClick={() => onSave({ name, description })}>
                {t('common.save')}
              </button>
            </div>
            <button type="button" className="quiet small danger" onClick={onDelete}>
              {t('groups.delete')}
            </button>
          </details>
        </>
      )}
    </article>
  );
}
