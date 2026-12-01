import { api, type StudyPlan } from '../api';
import { EmptyCalendarArt } from '../art';
import { courseColor } from '../course-view';
import { LoadFailed } from '../load-failed';
import { loadShare, termName } from '../plan-view';
import { useSession } from '../session';
import { useLoad } from '../ui';

/** The study plan (REQ-PLN-01..08): a feature Moodle does not have. "What do I take, and when?" */
export default function Plan() {
  const { me } = useSession();
  const { data, error } = useLoad(
    () => api.get<StudyPlan>(`/api/planning/students/${encodeURIComponent(me!.username)}/plan`),
    [me?.username],
  );
  if (!data) return error ? <LoadFailed title="Your study plan did not load" error={error} /> : <PlanSkeleton />;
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
      {data.terms.length === 0 ? (
        <section className="state">
          <EmptyCalendarArt />
          <p className="muted">No terms to plan.</p>
        </section>
      ) : (
        <ol className="timeline">
          {data.terms.map((t, i) => (
            <li key={t.term}>
              <span className="stop" aria-hidden="true">
                {i + 1}
              </span>
              <section className="term" data-testid={`term-${t.term}`}>
                <div className="term-head">
                  <h2>{termName(t.term)}</h2>
                  <p>{t.credits} credits</p>
                  <span className="load" aria-hidden="true">
                    <span style={{ transform: `scaleX(${loadShare(t.credits, data.creditLimit)})` }} />
                  </span>
                </div>
                <ul className="term-courses">
                  {t.courses.map((c) => (
                    <li key={c.code} className={`c${courseColor(c.code)}`}>
                      <strong>{c.code}</strong> <span>{c.title}</span> <small>{c.credits} cr</small>
                    </li>
                  ))}
                </ul>
              </section>
            </li>
          ))}
        </ol>
      )}
      {data.unplanned.length > 0 && <Unplanned courses={data.unplanned} />}
    </>
  );
}

/** What found no place in the plan, each with the backend's reason. */
function Unplanned({ courses }: { courses: StudyPlan['unplanned'] }) {
  return (
    <>
      <h2>Not in the plan</h2>
      <ul className="unplanned">
        {courses.map((u) => (
          <li key={u.code} className={`c${courseColor(u.code)}`}>
            <strong>{u.code}</strong> {u.title}: <span>{u.message}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function PlanSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        Loading…
      </p>
      <ol className="timeline" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <span className="stop" />
            <div className="term">
              <span className="bone" />
              <span className="bone wide" />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
