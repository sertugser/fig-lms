import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Advising, type ApprovalRequest, type ApprovalStatus } from '../api';
import { EmptyTrayArt } from '../art';
import { Badge } from '../components/badge';
import { courseColor } from '../course-view';
import { dateTime } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import type { Tone } from '../status-tone';
import { ErrorBox, Notice, useLoad } from '../ui';

const TONE: Record<ApprovalStatus, Tone> = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger' };

/**
 * Advisor approval (REQ-ADV-10). An advisor decides on the requests of the students they advise; a student sees their
 * own requests. The backend returns both kinds to the caller.
 */
export default function Approvals() {
  const { me } = useSession();
  const { data, error, reload } = useLoad(() => api.get<ApprovalRequest[]>('/api/advising/approvals'), []);
  const advising = useLoad(() => api.get<Advising>('/api/advising/advising'), []);
  const advisor = advising.data?.advisor;
  const [notice, setNotice] = useState<string | null>(null);
  if (!data) return error ? <LoadFailed title={t('approvals.loadFailed')} error={error} /> : <p className="muted">{t('common.loading')}</p>;

  const mine = data.filter((r) => r.student === me!.username);
  const others = data.filter((r) => r.student !== me!.username);
  const waiting = others.filter((r) => r.status === 'PENDING');
  const decided = others.filter((r) => r.status !== 'PENDING');
  const advises = others.length > 0;
  return (
    <>
      <h1>{t('approvals.title')}</h1>
      <p className="muted">{t('approvals.lead')}</p>
      {advisor && (
        <p data-testid="approvals-advisor">
          {t('approvals.yourAdvisor', { name: `${advisor.firstname} ${advisor.lastname}` })}
        </p>
      )}
      {notice && <Notice>{notice}</Notice>}
      {advises && (
        <section aria-labelledby="waiting-title">
          <h2 id="waiting-title">{t('approvals.waiting')}</h2>
          {waiting.length === 0 ? (
            <p className="muted">{t('approvals.noneWaiting')}</p>
          ) : (
            <ul className="approval-list">
              {waiting.map((r) => (
                <li key={r.id}>
                  <Decide
                    request={r}
                    onDecided={(approved) => {
                      setNotice(approved ? t('approvals.approvedMsg') : t('approvals.rejectedMsg'));
                      reload();
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {(!advises || mine.length > 0) && (
        <section aria-labelledby="mine-title">
          <h2 id="mine-title">{t('approvals.mine')}</h2>
          {mine.length === 0 ? (
            <section className="state">
              <EmptyTrayArt />
              <p className="muted">{t('approvals.noneMine')}</p>
            </section>
          ) : (
            <RequestList requests={mine} />
          )}
        </section>
      )}
      {decided.length > 0 && (
        <section aria-labelledby="decided-title">
          <h2 id="decided-title">{t('approvals.decided')}</h2>
          <RequestList requests={decided} />
        </section>
      )}
    </>
  );
}

function Decide({ request: r, onDecided }: { request: ApprovalRequest; onDecided: (approved: boolean) => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  async function decide(approved: boolean) {
    setError(null);
    setBusy(true);
    try {
      await api.post(`/api/advising/approvals/${r.id}/decision`, { approved, note: note.trim() || null });
      onDecided(approved);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }
  return (
    <article className={`card approval c${courseColor(r.course)}`} data-testid={`approval-${r.id}`}>
      <h3>{t('approvals.asks', { student: r.student, course: r.course })}</h3>
      <p className="muted">{t('approvals.requestedOn', { date: dateTime(r.requestedAt) })}</p>
      <ErrorBox error={error} />
      <label>
        {t('approvals.note')}
        <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="actions">
        <button type="button" disabled={busy} onClick={() => decide(true)}>
          {t('approvals.approve')}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={() => decide(false)}>
          {t('approvals.reject')}
        </button>
      </div>
    </article>
  );
}

function RequestList({ requests }: { requests: ApprovalRequest[] }) {
  return (
    <ul className="approval-list">
      {requests.map((r) => (
        <li key={r.id} className={`card approval c${courseColor(r.course)}`}>
          <div className="approval-head">
            <h3>
              {r.student} · <Link to={`/courses/${r.course}`}>{r.course}</Link>
            </h3>
            <Badge tone={TONE[r.status]}>{t(`approvals.status.${r.status}`)}</Badge>
          </div>
          <p className="muted">
            {t('approvals.requestedOn', { date: dateTime(r.requestedAt) })}
            {r.decidedAt && ` · ${t('approvals.decidedBy', { name: r.decidedBy ?? '', date: dateTime(r.decidedAt) })}`}
          </p>
          {r.note && <p className="approval-note">“{r.note}”</p>}
        </li>
      ))}
    </ul>
  );
}
