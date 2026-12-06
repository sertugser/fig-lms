import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type CourseDetails, type Participant, type Role, type UserAccount } from '../api';
import { manualStatus, participantState, roleLabel } from '../admin-view';
import { CAN, courseAccess, has } from '../capabilities';
import { Badge } from '../components/badge';
import { GroupFilter, groupQuery } from '../components/group-filter';
import { courseColor } from '../course-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { ErrorBox, Notice, useLoad } from '../ui';

const ROLE_ORDER: Role[] = ['STUDENT', 'TEACHER', 'EDITING_TEACHER', 'MANAGER'];

/**
 * Who is in a course, and the way to add someone: students, and teachers by giving the Teacher role (REQ-CRS-05,
 * REQ-CRS-07, REQ-IDN-05). Moodle's "Participants" page with its "Enrol users" dialog.
 */
export default function Participants() {
  const { shortname = '' } = useParams();
  const { me } = useSession();
  const c = encodeURIComponent(shortname);
  const [group, setGroup] = useState<number | null>(null);
  const page = useLoad(async () => {
    const [participants, roles, access, details] = await Promise.all([
      api.get<Participant[]>(`/api/course/courses/${c}/participants${groupQuery(group)}`),
      api.get<Role[]>(`/api/course/courses/${c}/assignable-roles`),
      courseAccess(shortname),
      api.get<CourseDetails>(`/api/course/courses/${c}`),
    ]);
    const users = me?.siteAdmin ? await api.get<UserAccount[]>('/api/identity/users') : [];
    return { participants, roles: ROLE_ORDER.filter((r) => roles.includes(r)), access, users, roleNames: details.options.roleNames };
  }, [shortname, me?.siteAdmin, group]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  if (!page.data) return page.error ? <LoadFailed title={t('participants.loadFailed')} error={page.error} /> : <p className="muted">{t('common.loading')}</p>;
  const { participants, roles, access, users, roleNames } = page.data;
  const mayEnrol = has(access, CAN.enrolManual);

  async function suspend(p: Participant, suspended: boolean) {
    setError(null);
    try {
      await api.put(`/api/course/courses/${c}/enrolments/${encodeURIComponent(p.username)}/suspended`, { suspended });
      setNotice(t(suspended ? 'participants.suspendedDone' : 'participants.reactivatedDone', { user: p.fullName }));
      page.reload();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div className={`c${courseColor(shortname)} admin-page`}>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / {t('course.participants')}
      </p>
      <h1>{t('course.participants')}</h1>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      {mayEnrol && roles.length > 0 && (
        <EnrolForm
          course={shortname}
          roles={roles}
          users={users}
          onEnrolled={(text) => {
            setNotice(text);
            page.reload();
          }}
        />
      )}
      <GroupFilter course={shortname} value={group} onChange={setGroup} />
      <ParticipantTable participants={participants} mayEnrol={mayEnrol} onSuspend={suspend} roleNames={roleNames} />
    </div>
  );
}

function EnrolForm({ course, roles, users, onEnrolled }: { course: string; roles: Role[]; users: UserAccount[]; onEnrolled: (text: string) => void }) {
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>(roles.includes('STUDENT') ? 'STUDENT' : roles[0]);
  const [error, setError] = useState<unknown>(null);

  async function enrol(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.post(`/api/course/courses/${encodeURIComponent(course)}/enrolments`, { username: username.trim(), role });
      setUsername('');
      onEnrolled(t('participants.enrolled', { user: username.trim(), role: t(`role.${role}`) }));
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form className="card admin-form" onSubmit={enrol} aria-labelledby="enrol-title">
      <h2 id="enrol-title">{t('participants.enrol')}</h2>
      <p className="muted">{t('participants.enrolHint')}</p>
      <ErrorBox error={error} />
      <div className="admin-row">
        <label>
          {t('participants.username')}
          <input value={username} onChange={(e) => setUsername(e.target.value)} list="known-users" autoComplete="off" required />
          {users.length > 0 && (
            <datalist id="known-users">
              {users.map((u) => (
                <option key={u.username} value={u.username}>
                  {u.firstname} {u.lastname}
                </option>
              ))}
            </datalist>
          )}
        </label>
        <label>
          {t('participants.role')}
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">{t('participants.enrolButton')}</button>
      </div>
    </form>
  );
}

function ParticipantTable({
  participants,
  mayEnrol,
  onSuspend,
  roleNames,
}: {
  participants: Participant[];
  mayEnrol: boolean;
  onSuspend: (p: Participant, suspended: boolean) => void;
  roleNames: Partial<Record<Role, string>>;
}) {
  if (participants.length === 0) return <p className="muted">{t('participants.none')}</p>;
  return (
    <div className="scroll" role="region" aria-labelledby="participants-title" tabIndex={0}>
      <h2 id="participants-title" className="sr-only">
        {t('course.participants')}
      </h2>
      <table data-testid="participants" className="admin-table">
        <thead>
          <tr>
            <th scope="col">{t('participants.name')}</th>
            <th scope="col">{t('participants.roles')}</th>
            <th scope="col">{t('participants.enrolments')}</th>
            <th scope="col">{t('groups.title')}</th>
            <th scope="col">{t('common.status')}</th>
            {mayEnrol && <th scope="col" aria-label={t('common.status')} />}
          </tr>
        </thead>
        <tbody>
          {[...participants]
            .sort((a, b) => a.username.localeCompare(b.username))
            .map((p) => (
              <ParticipantRow key={p.username} participant={p} mayEnrol={mayEnrol} onSuspend={onSuspend} roleNames={roleNames} />
            ))}
        </tbody>
      </table>
    </div>
  );
}

const STATE_TONE = { active: 'success', suspended: 'danger', notCurrent: 'warning' } as const;

function ParticipantRow({
  participant: p,
  mayEnrol,
  onSuspend,
  roleNames,
}: {
  participant: Participant;
  mayEnrol: boolean;
  onSuspend: (p: Participant, suspended: boolean) => void;
  roleNames: Partial<Record<Role, string>>;
}) {
  const state = participantState(p);
  const manual = manualStatus(p);
  return (
    <tr data-testid={`participant-${p.username}`}>
      <th scope="row">
        {p.fullName} <span className="muted">{p.username}</span>
      </th>
      <td>{p.roles.map((r) => roleLabel(r, roleNames)).join(', ')}</td>
      <td>{[...new Set(p.enrolments.map((e) => t(`method.${e.method}`)))].join(', ')}</td>
      <td>{p.groups.join(', ')}</td>
      <td>
        <Badge tone={STATE_TONE[state]}>{t(`participants.${state}`)}</Badge>
      </td>
      {mayEnrol && (
        <td>
          {manual && (
            <button type="button" className="secondary small" onClick={() => onSuspend(p, manual === 'ACTIVE')}>
              {manual === 'ACTIVE' ? t('participants.suspend') : t('participants.reactivate')}
            </button>
          )}
        </td>
      )}
    </tr>
  );
}
