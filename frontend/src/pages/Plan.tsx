import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type Curriculum, type CurriculumEditorView, type CurriculumCourse, type PlanGoal, type PlannedCourse, type PlanPreferences, type PlanTerm, type PlanningStudents, type StudyPlan } from '../api';
import { EmptyCalendarArt } from '../art';
import { Badge } from '../components/badge';
import { Segmented } from '../components/segmented';
import { courseColor } from '../course-view';
import { grade } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import {
  loadShare,
  pastTerms,
  pinTargets,
  plannedTerms,
  rowState,
  termName,
  toggleSkipped,
  unplannedText,
  warningText,
  whyText,
  type RowState,
} from '../plan-view';
import { useSession } from '../session';
import type { Tone } from '../status-tone';
import { ErrorBox, Notice, useLoad } from '../ui';

/**
 * The study plan (REQ-PLN-01..08) and the curriculum around it (REQ-PLN-11): what the student completed or is taking,
 * the plan for the next terms with the settings and rules behind it (REQ-PLN-12..15), and every course of the curriculum
 * with where it stands. Moodle has none of this.
 */
export default function Plan() {
  const { me } = useSession();
  const [query, setQuery] = useSearchParams();
  const who = useLoad(() => api.get<PlanningStudents>('/api/planning/students'), [me?.username]);
  if (!who.data) return who.error ? <LoadFailed title={t('plan.loadFailed')} error={who.error} /> : <PlanSkeleton />;
  if (!who.data.staff) return <StudentPlan username={me!.username} mayChange title={t('plan.title')} />;

  // REQ-PLN-17: the site administrator and advisors do not plan their own studies; they open a student's plan.
  const { students, mayChange } = who.data;
  const chosen = students.find((s) => s.username === query.get('student'))?.username ?? students[0]?.username;
  const picker = (
    <label className="plan-student">
      {t('plan.student')}
      <select value={chosen} onChange={(e) => setQuery({ student: e.target.value })}>
        {students.map((s) => (
          <option key={s.username} value={s.username}>
            {s.fullName} ({s.username})
          </option>
        ))}
      </select>
    </label>
  );
  const lead = (
    <p className="muted">
      {mayChange ? t('plan.staffLeadAdmin') : t('plan.staffLeadAdvisor')} <Link to="/curriculum">{t('plan.editCurriculum')}</Link>
    </p>
  );
  if (!chosen) {
    return (
      <>
        <h1>{t('plan.staffTitle')}</h1>
        {lead}
        <p className="muted">{t('plan.noStudents')}</p>
      </>
    );
  }
  return <StudentPlan key={chosen} username={chosen} mayChange={mayChange} title={t('plan.staffTitle')} lead={lead} picker={picker} />;
}

/** One student's plan; {@code mayChange} shows the settings, the free-term buttons and the pins (REQ-PLN-10). */
function StudentPlan({
  username,
  mayChange,
  title,
  lead,
  picker,
}: {
  username: string;
  mayChange: boolean;
  title: string;
  lead?: ReactNode;
  picker?: ReactNode;
}) {
  const student = `/api/planning/students/${encodeURIComponent(username)}`;
  const { data, error, reload } = useLoad(async () => {
    const [plan, curriculum, editor] = await Promise.all([
      api.get<StudyPlan>(`${student}/plan`),
      api.get<Curriculum>(`${student}/curriculum`),
      api.get<CurriculumEditorView>('/api/planning/curriculum'),
    ]);
    return { plan, curriculum, canEditCurriculum: editor.canEdit };
  }, [student]);
  const [changeError, setChangeError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  if (!data) return error ? <LoadFailed title={t('plan.loadFailed')} error={error} /> : <PlanSkeleton />;
  const { plan, curriculum, canEditCurriculum } = data;

  /** Sends a change, then loads the plan again; the plan stays on screen while the solver runs. */
  async function change(send: () => Promise<unknown>, notice = false) {
    setChangeError(null);
    setSaved(false);
    try {
      await send();
      reload();
      setSaved(notice);
    } catch (err) {
      setChangeError(err);
    }
  }
  const saveSettings = (settings: PlanPreferences, notice = false) => change(() => api.put(`${student}/preferences`, settings), notice);
  const pin = (code: string, term: string) =>
    change(() => (term === '' ? api.delete(`${student}/pins/${code}`) : api.put(`${student}/pins/${code}`, { term })));

  return (
    <>
      <h1>{title}</h1>
      {lead}
      {picker}
      <p className="muted">
        {t('plan.limit', { n: plan.creditLimit })} · {plan.valid ? t('plan.valid') : t('plan.invalid')}
      </p>
      <Progress curriculum={curriculum} />
      <History courses={curriculum.courses} />
      <h2 className="plan-section">{t('plan.next')}</h2>
      <div className="plan-controls">
        {mayChange && (
          <PlanSettings key={JSON.stringify(plan.settings)} settings={plan.settings} creditLimit={plan.creditLimit} onSave={(s) => saveSettings(s, true)} />
        )}
        <Rules plan={plan} />
      </div>
      {saved && <Notice>{t('plan.saved')}</Notice>}
      <ErrorBox error={changeError} />
      {plan.pinConflicts.map((c) => (
        <div className="alert warn" key={c.code}>
          {t('plan.conflict', {
            code: c.code,
            term: termName(c.term),
            problems: c.problems.map((p) => t(`plan.problem.${p}`)).join('; '),
          })}
        </div>
      ))}
      {plan.warnings.map((w) => (
        <div className="alert warn" key={w}>
          {warningText(w)}
        </div>
      ))}
      <Timeline
        plan={plan}
        onSkip={mayChange ? (term) => saveSettings({ ...plan.settings, skippedTerms: toggleSkipped(plan.settings.skippedTerms, term) }) : undefined}
        onPin={mayChange ? pin : undefined}
      />
      {plan.unplanned.length > 0 && <Unplanned courses={plan.unplanned} />}
      <CurriculumTable courses={curriculum.courses} planned={plannedTerms(plan)} canEdit={canEditCurriculum} />
    </>
  );
}

/** REQ-PLN-06, REQ-PLN-12: how many terms, credits per term, the goal and the hard-course rule. */
function PlanSettings({
  settings,
  creditLimit,
  onSave,
}: {
  settings: PlanPreferences;
  creditLimit: number;
  onSave: (settings: PlanPreferences) => void;
}) {
  const [terms, setTerms] = useState(settings.terms);
  const [maxCredits, setMaxCredits] = useState(settings.maxCreditsPerTerm === null ? '' : String(settings.maxCreditsPerTerm));
  const [goal, setGoal] = useState<PlanGoal>(settings.goal);
  const [spreadHard, setSpreadHard] = useState(settings.spreadHardCourses);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({ ...settings, terms, maxCreditsPerTerm: maxCredits === '' ? null : Number(maxCredits), goal, spreadHardCourses: spreadHard });
  }

  return (
    <form className="card plan-settings" onSubmit={submit} aria-labelledby="plan-settings-title">
      <h3 id="plan-settings-title">{t('plan.settings')}</h3>
      <p className="muted">{t('plan.settingsHint')}</p>
      <div className="plan-settings-fields">
        <label>
          {t('plan.terms')}
          <select value={terms} onChange={(e) => setTerms(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('plan.maxCredits')}
          <input
            type="number"
            min={1}
            max={creditLimit}
            placeholder={t('plan.noPreference')}
            value={maxCredits}
            onChange={(e) => setMaxCredits(e.target.value)}
          />
        </label>
      </div>
      <Segmented<PlanGoal>
        legend={t('plan.goal')}
        value={goal}
        options={[
          { value: 'FINISH_EARLY', label: t('plan.goal.FINISH_EARLY') },
          { value: 'BALANCED', label: t('plan.goal.BALANCED') },
        ]}
        onChange={setGoal}
      />
      <label className="inline">
        <input type="checkbox" checked={spreadHard} onChange={(e) => setSpreadHard(e.target.checked)} />{' '}
        {t('plan.spreadHard')}
      </label>
      <button type="submit">{t('plan.save')}</button>
    </form>
  );
}

/** The rules the planner keeps, with the student's current values (REQ-PLN-02..08, 12..14). */
function Rules({ plan }: { plan: StudyPlan }) {
  const s = plan.settings;
  return (
    <section className="card plan-rules" aria-labelledby="plan-rules-title">
      <h3 id="plan-rules-title">{t('plan.rules')}</h3>
      <h4>{t('plan.rules.fixed')}</h4>
      <ul>
        <li>{t('plan.rules.prerequisites')}</li>
        <li>{t('plan.rules.limit', { n: plan.creditLimit })}</li>
        <li>{t('plan.rules.offered')}</li>
        <li>{t('plan.rules.skipped')}</li>
      </ul>
      <h4>{t('plan.rules.then')}</h4>
      <ul>
        <li>{t('plan.rules.fewest')}</li>
      </ul>
      <h4>{t('plan.rules.prefs')}</h4>
      <ul>
        <li>{s.maxCreditsPerTerm === null ? t('plan.rules.pref.creditsNone') : t('plan.rules.pref.credits', { n: s.maxCreditsPerTerm })}</li>
        <li>{s.spreadHardCourses ? t('plan.rules.pref.hardOn') : t('plan.rules.pref.hardOff')}</li>
        <li>{t(`plan.rules.pref.${s.goal}`)}</li>
        <li>{t('plan.rules.pins')}</li>
      </ul>
    </section>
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

function Timeline({ plan, onSkip, onPin }: { plan: StudyPlan; onSkip?: (term: string) => void; onPin?: (code: string, term: string) => void }) {
  if (plan.terms.length === 0) {
    return (
      <section className="state">
        <EmptyCalendarArt />
        <p className="muted">{t('plan.noTerms')}</p>
      </section>
    );
  }
  let number = 0;
  return (
    <ol className="timeline">
      {plan.terms.map((term) => (
        <li key={term.term} className={term.skipped ? 'skipped' : undefined}>
          <span className="stop" aria-hidden="true">
            {term.skipped ? '–' : ++number}
          </span>
          <section className="term" data-testid={`term-${term.term}`}>
            <div className="term-head">
              <h3>{termName(term.term)}</h3>
              {!term.skipped && (
                <>
                  <p>{t('plan.credits', { n: term.credits })}</p>
                  <span className="load" aria-hidden="true">
                    <span style={{ transform: `scaleX(${loadShare(term.credits, plan.creditLimit)})` }} />
                  </span>
                </>
              )}
              {onSkip && (
                <button type="button" className="quiet small" onClick={() => onSkip(term.term)}>
                  {term.skipped ? t('plan.unskip') : t('plan.skip')}
                </button>
              )}
            </div>
            {term.skipped ? (
              <p className="muted">{t('plan.skippedTerm')}</p>
            ) : (
              <ul className="term-courses">
                {term.courses.map((c) => (
                  <TimelineCourse key={c.code} course={c} term={term} terms={plan.terms} onPin={onPin} />
                ))}
              </ul>
            )}
          </section>
        </li>
      ))}
    </ol>
  );
}

/** A planned course: why it is here (REQ-PLN-15) and a choice to pin it to another term (REQ-PLN-14). */
function TimelineCourse({
  course: c,
  term,
  terms,
  onPin,
}: {
  course: PlannedCourse;
  term: PlanTerm;
  terms: PlanTerm[];
  onPin?: (code: string, term: string) => void;
}) {
  return (
    <li className={`c${courseColor(c.code)}${c.pinned ? ' pinned' : ''}`} data-testid={`planned-${c.code}`}>
      <strong>{c.code}</strong> <span>{c.title}</span>
      <small>
        {t('plan.cr', { n: c.credits })}
        {c.pinned && (
          <>
            {' · '}
            <Badge tone="primary">{t('plan.pinned')}</Badge>
          </>
        )}
      </small>
      <small className="why">{whyText(c.why)}</small>
      {onPin && (
      <select
        aria-label={t('plan.move', { code: c.code })}
        value={c.pinned ? term.term : ''}
        onChange={(e) => onPin(c.code, e.target.value)}
      >
        <option value="">{t('plan.auto')}</option>
        {pinTargets(c, terms).map((target) => (
          <option key={target} value={target}>
            {termName(target)}
          </option>
        ))}
      </select>
      )}
    </li>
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
            <strong>{u.code}</strong> {u.title}: <span>{unplannedText(u)}</span>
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
function CurriculumTable({ courses, planned, canEdit }: { courses: CurriculumCourse[]; planned: Map<string, string>; canEdit: boolean }) {
  return (
    <section aria-labelledby="curriculum-title" className="curriculum">
      <h2 id="curriculum-title" className="plan-section">
        {t('plan.curriculum')}
      </h2>
      {canEdit && (
        <p>
          <Link to="/curriculum">{t('plan.editCurriculum')}</Link>
        </p>
      )}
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
