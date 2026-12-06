import { api, type Curriculum, type CurriculumCourse, type StudyPlan } from '../api';
import { EmptyCalendarArt } from '../art';
import { Badge } from '../components/badge';
import { courseColor } from '../course-view';
import { grade } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { loadShare, pastTerms, plannedTerms, rowState, termName, warningText, type RowState } from '../plan-view';
import { useSession } from '../session';
import type { Tone } from '../status-tone';
import { useLoad } from '../ui';

/**
 * The study plan (REQ-PLN-01..08) and the curriculum around it (REQ-PLN-11): what the student completed or is taking,
 * the plan for the next terms, and every course of the curriculum with where it stands. Moodle has none of this.
 */
export default function Plan() {
  const { me } = useSession();
  const { data, error } = useLoad(async () => {
    const student = `/api/planning/students/${encodeURIComponent(me!.username)}`;
    const [plan, curriculum] = await Promise.all([api.get<StudyPlan>(`${student}/plan`), api.get<Curriculum>(`${student}/curriculum`)]);
    return { plan, curriculum };
  }, [me?.username]);
  if (!data) return error ? <LoadFailed title={t('plan.loadFailed')} error={error} /> : <PlanSkeleton />;
  const { plan, curriculum } = data;
  return (
    <>
      <h1>{t('plan.title')}</h1>
      <p className="muted">
        {t('plan.limit', { n: plan.creditLimit })} · {plan.valid ? t('plan.valid') : t('plan.invalid')}
      </p>
      <Progress curriculum={curriculum} />
      <History courses={curriculum.courses} />
      <h2 className="plan-section">{t('plan.next')}</h2>
      {plan.warnings.map((w) => (
        <div className="alert warn" key={w}>
          {warningText(w)}
        </div>
      ))}
      <Timeline plan={plan} />
      {plan.unplanned.length > 0 && <Unplanned courses={plan.unplanned} />}
      <CurriculumTable courses={curriculum.courses} planned={plannedTerms(plan)} />
    </>
  );
}

/** How much of the curriculum is done and running, in credits. */
function Progress({ curriculum }: { curriculum: Curriculum }) {
  const { totalCredits: total, completedCredits: done, inProgressCredits: running } = curriculum;
  return (
    <div className="curriculum-progress" data-testid="curriculum-progress">
      <p>{t('plan.progress', { done, total, running })}</p>
      <span className="load stacked" aria-hidden="true">
        <span className="running" style={{ transform: `scaleX(${loadShare(done + running, total)})` }} />
        <span style={{ transform: `scaleX(${loadShare(done, total)})` }} />
      </span>
    </div>
  );
}

/** The terms behind the plan: courses completed (with the course total) and courses running now. */
function History({ courses }: { courses: CurriculumCourse[] }) {
  const terms = pastTerms(courses);
  return (
    <>
      <h2 className="plan-section">{t('plan.history')}</h2>
      {terms.length === 0 ? (
        <p className="muted">{t('plan.historyNone')}</p>
      ) : (
        <ol className="timeline history">
          {terms.map((term) => (
            <li key={term.term}>
              <span className="stop" aria-hidden="true">
                ✓
              </span>
              <section className="term" data-testid={`past-${term.term}`}>
                <div className="term-head">
                  <h3>{termName(term.term)}</h3>
                  <p>{t('plan.credits', { n: term.credits })}</p>
                </div>
                <ul className="term-courses">
                  {term.courses.map((c) => (
                    <li key={c.code} className={`c${courseColor(c.code)}`}>
                      <strong>{c.code}</strong> <span>{c.title}</span>
                      <small>
                        <StateBadge state={{ kind: c.state as RowState['kind'] }} />
                        {c.grade !== null && ` ${t('plan.grade', { grade: grade(c.grade) })}`}
                      </small>
                    </li>
                  ))}
                </ul>
              </section>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function Timeline({ plan }: { plan: StudyPlan }) {
  if (plan.terms.length === 0) {
    return (
      <section className="state">
        <EmptyCalendarArt />
        <p className="muted">{t('plan.noTerms')}</p>
      </section>
    );
  }
  return (
    <ol className="timeline">
      {plan.terms.map((term, i) => (
        <li key={term.term}>
          <span className="stop" aria-hidden="true">
            {i + 1}
          </span>
          <section className="term" data-testid={`term-${term.term}`}>
            <div className="term-head">
              <h3>{termName(term.term)}</h3>
              <p>{t('plan.credits', { n: term.credits })}</p>
              <span className="load" aria-hidden="true">
                <span style={{ transform: `scaleX(${loadShare(term.credits, plan.creditLimit)})` }} />
              </span>
            </div>
            <ul className="term-courses">
              {term.courses.map((c) => (
                <li key={c.code} className={`c${courseColor(c.code)}`}>
                  <strong>{c.code}</strong> <span>{c.title}</span> <small>{t('plan.cr', { n: c.credits })}</small>
                </li>
              ))}
            </ul>
          </section>
        </li>
      ))}
    </ol>
  );
}

/** What found no place in the plan, each with the backend's reason. */
function Unplanned({ courses }: { courses: StudyPlan['unplanned'] }) {
  return (
    <>
      <h2>{t('plan.unplanned')}</h2>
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

const STATE_TONE: Record<RowState['kind'], Tone> = {
  COMPLETED: 'success',
  IN_PROGRESS: 'primary',
  PLANNED: 'neutral',
  UNPLANNED: 'warning',
};

function StateBadge({ state }: { state: RowState }) {
  const text =
    state.kind === 'PLANNED' ? t('plan.state.PLANNED', { term: termName(state.term ?? '') }) : t(`plan.state.${state.kind}`);
  return <Badge tone={STATE_TONE[state.kind]}>{text}</Badge>;
}

/** Every course of the curriculum: credits, when it is taught, what it needs, and where it stands for the student. */
function CurriculumTable({ courses, planned }: { courses: CurriculumCourse[]; planned: Map<string, string> }) {
  return (
    <section aria-labelledby="curriculum-title" className="curriculum">
      <h2 id="curriculum-title" className="plan-section">
        {t('plan.curriculum')}
      </h2>
      <div className="scroll" role="region" aria-labelledby="curriculum-title" tabIndex={0}>
        <table data-testid="curriculum">
          <thead>
            <tr>
              <th scope="col">{t('plan.col.code')}</th>
              <th scope="col">{t('plan.col.course')}</th>
              <th scope="col">{t('plan.col.credits')}</th>
              <th scope="col">{t('plan.col.offered')}</th>
              <th scope="col">{t('plan.col.prerequisites')}</th>
              <th scope="col">{t('plan.col.state')}</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((c) => (
              <CurriculumRow key={c.code} course={c} state={rowState(c, planned)} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CurriculumRow({ course: c, state }: { course: CurriculumCourse; state: RowState }) {
  return (
    <tr className={`c${courseColor(c.code)}`}>
      <th scope="row">{c.code}</th>
      <td>{c.title}</td>
      <td data-label={t('plan.col.credits')}>{c.credits}</td>
      <td data-label={t('plan.col.offered')}>{t(`plan.offered.${c.offered}`)}</td>
      <td data-label={t('plan.col.prerequisites')}>
        {c.prerequisites.length > 0 ? c.prerequisites.join(', ') : t('plan.noPrerequisites')}
      </td>
      <td className="curriculum-state">
        <StateBadge state={state} />
        {c.grade !== null && <span className="muted"> {t('plan.grade', { grade: grade(c.grade) })}</span>}
        {state.plannedAgain && <small className="muted">{t('plan.plannedAgain', { term: termName(state.plannedAgain) })}</small>}
      </td>
    </tr>
  );
}

function PlanSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        {t('common.loading')}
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
