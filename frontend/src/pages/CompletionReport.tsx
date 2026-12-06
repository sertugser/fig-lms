import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type CompletionStatus, type Participant } from '../api';
import { CAN, courseAccess, has } from '../capabilities';
import { Badge } from '../components/badge';
import { CriteriaStatus } from '../components/completion';
import { courseColor } from '../course-view';
import { dateTime } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ErrorBox, Notice, useLoad } from '../ui';

/**
 * Course completion of every student (REQ-ADV-05), for staff with report/completion:view, and "Mark as complete"
 * for a teacher whose role is a criterion (moodle/course:markcomplete). Moodle's course completion report.
 */
export default function CompletionReport() {
  const { shortname = '' } = useParams();
  const c = encodeURIComponent(shortname);
  const page = useLoad(async () => {
    const [access, participants] = await Promise.all([courseAccess(shortname), api.get<Participant[]>(`/api/course/courses/${c}/participants`)]);
    const students = participants.filter((p) => p.roles.includes('STUDENT')).sort((a, b) => a.username.localeCompare(b.username));
    const statuses = await Promise.all(
      students.map((p) => api.get<CompletionStatus>(`/api/advising/courses/${c}/completion/${encodeURIComponent(p.username)}`)),
    );
    return { access, rows: students.map((p, i) => ({ student: p, status: statuses[i] })) };
  }, [shortname]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  if (!page.data) return page.error ? <LoadFailed title={t('completion.loadFailed')} error={page.error} /> : <p className="muted">{t('common.loading')}</p>;
  const { access, rows } = page.data;
  const mayMark = has(access, CAN.markComplete);

  async function mark(username: string, name: string) {
    setNotice(null);
    setError(null);
    try {
      await api.post(`/api/advising/courses/${c}/completion/${encodeURIComponent(username)}/mark`);
      setNotice(t('completion.marked', { user: name }));
      page.reload();
    } catch (e) {
      setError(e);
    }
  }

  const tracked = rows.some((r) => r.status.tracked);
  return (
    <div className={`c${courseColor(shortname)} admin-page`}>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / {t('completion.report')}
      </p>
      <h1>{t('completion.report')}</h1>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
      {!tracked ? (
        <p className="muted">
          {t('completion.notTracked')} <Link to={`/courses/${shortname}/settings`}>{t('course.settings')}</Link>
        </p>
      ) : (
        <div className="scroll" role="region" aria-label={t('completion.report')} tabIndex={0}>
          <table className="admin-table" data-testid="completion-report">
            <thead>
              <tr>
                <th scope="col">{t('common.student')}</th>
                <th scope="col">{t('common.status')}</th>
                <th scope="col">{t('completion.criteria')}</th>
                {mayMark && <th scope="col" aria-label={t('completion.mark')} />}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ student, status }) => (
                <tr key={student.username} data-testid={`completion-${student.username}`}>
                  <th scope="row">
                    {student.fullName} <span className="muted">{student.username}</span>
                  </th>
                  <td>
                    {status.complete ? (
                      <Badge tone="success">{t('completion.completeOn', { date: dateTime(status.timeCompleted) })}</Badge>
                    ) : (
                      <Badge tone="warning">{t('completion.notComplete')}</Badge>
                    )}
                  </td>
                  <td>
                    <CriteriaStatus status={status} />
                  </td>
                  {mayMark && (
                    <td>
                      {!status.complete && status.criteria.some((x) => x.type === 'ROLE' && !x.met) && (
                        <button type="button" className="secondary small" onClick={() => mark(student.username, student.fullName)}>
                          {t('completion.mark')}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
