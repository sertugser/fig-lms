import { api, type PrerequisiteCheck } from '../api';
import { t } from '../i18n';
import { useLoad } from '../ui';

/**
 * Before a student tries to enrol: the course's prerequisites and which of them they have not completed yet
 * (REQ-ADV-09, GET /api/advising/prerequisite-check). Nothing when the course has none.
 */
export function PrerequisiteInfo({ course, username }: { course: string; username: string }) {
  const { data } = useLoad(async () => {
    const c = encodeURIComponent(course);
    const { prerequisites } = await api.get<{ prerequisites: string[] }>(`/api/advising/courses/${c}/prerequisites`);
    if (prerequisites.length === 0) return null;
    const check = await api.get<PrerequisiteCheck>(`/api/advising/prerequisite-check?student=${encodeURIComponent(username)}&course=${c}`);
    return { prerequisites, missing: check.missingPrerequisites };
  }, [course, username]);
  if (!data) return null;
  return (
    <div className="prerequisite-info" data-testid="prerequisite-info">
      <p>{t('prerequisites.title')}</p>
      <ul className="criteria-status">
        {data.prerequisites.map((p) => {
          const done = !data.missing.includes(p);
          return (
            <li key={p} className={done ? 'met' : undefined}>
              <span aria-hidden="true">{done ? '✓' : '○'}</span> {p} — {done ? t('prerequisites.done') : t('prerequisites.missing')}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
