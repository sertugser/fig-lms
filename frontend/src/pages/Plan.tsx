import { api, type StudyPlan } from '../api';
import { useSession } from '../session';
import { Loading, useLoad } from '../ui';

/** The study plan (REQ-PLN-01..08): a feature Moodle does not have. */
export default function Plan() {
  const { me } = useSession();
  const { data, error } = useLoad(
    () => api.get<StudyPlan>(`/api/planning/students/${encodeURIComponent(me!.username)}/plan`),
    [me?.username],
  );
  if (!data) return <Loading error={error} />;
  return (
    <>
      <h1>My study plan</h1>
      <p className="muted">
        Credit limit {data.creditLimit} per term · {data.valid ? 'every rule is met' : 'the plan breaks a rule'}
        {data.completed.length > 0 && ` · completed: ${data.completed.join(', ')}`}
      </p>
      {data.warnings.map((w) => (
        <div className="alert warn" key={w}>
          {w}
        </div>
      ))}
      <div className="terms">
        {data.terms.map((t) => (
          <section className="card" key={t.term} data-testid={`term-${t.term}`}>
            <h2>{t.term.replace('-', ' ').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())}</h2>
            <ul>
              {t.courses.map((c) => (
                <li key={c.code}>
                  <strong>{c.code}</strong> {c.title} <span className="muted">{c.credits} cr</span>
                </li>
              ))}
            </ul>
            <p className="muted">{t.credits} credits</p>
          </section>
        ))}
      </div>
      {data.unplanned.length > 0 && (
        <>
          <h2>Not in the plan</h2>
          <ul>
            {data.unplanned.map((u) => (
              <li key={u.code}>
                <strong>{u.code}</strong> {u.title}: {u.message}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
