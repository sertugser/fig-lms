import { api, type Group } from '../api';
import { t } from '../i18n';
import { useLoad } from '../ui';

/**
 * "Separate groups: Group A" above a course list (REQ-CRS-14): choose one group or all the groups the user may see.
 * Nothing when the course has no group the user may see.
 */
export function GroupFilter({ course, value, onChange }: { course: string; value: number | null; onChange: (group: number | null) => void }) {
  const { data } = useLoad(() => api.get<Group[]>(`/api/course/courses/${encodeURIComponent(course)}/groups`), [course]);
  if (!data || data.length === 0) return null;
  return (
    <label className="group-filter">
      {t('groups.filter')}
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">{t('groups.all')}</option>
        {data.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The query string of a group filter. */
export const groupQuery = (group: number | null) => (group === null ? '' : `?group=${group}`);
