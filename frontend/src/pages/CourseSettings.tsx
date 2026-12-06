import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type CategoryView, type CourseApprovalSettings, type CourseDetails, type EnrolmentMethodView, type SelfEnrolmentSettings } from '../api';
import { coursesOf, toggled } from '../admin-view';
import { CompletionCriteriaCard } from '../components/completion';
import { CourseForm } from '../components/course-form';
import { courseFormOf } from '../course-form';
import { forgetCourseLanguage } from '../course-language';
import { CAN, courseAccess, has } from '../capabilities';
import { courseColor } from '../course-view';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { ErrorBox, Notice, useLoad } from '../ui';

/**
 * What staff with moodle/course:update set for a course: prerequisites (REQ-ADV-09), credits (REQ-ADV-11), advisor
 * approval (REQ-ADV-10), self enrolment (REQ-CRS-08, with enrol/self:config) and whether students see their grades.
 */
export default function CourseSettings() {
  const { shortname = '' } = useParams();
  const c = encodeURIComponent(shortname);
  const page = useLoad(async () => {
    const access = await courseAccess(shortname);
    if (!has(access, CAN.updateCourse)) return { access, editable: null };
    const [details, settings, prerequisites, categories, self] = await Promise.all([
      api.get<CourseDetails>(`/api/course/courses/${c}`),
      api.get<CourseApprovalSettings>(`/api/advising/courses/${c}/settings`),
      api.get<{ prerequisites: string[] }>(`/api/advising/courses/${c}/prerequisites`),
      api.get<CategoryView[]>('/api/course/categories'),
      has(access, CAN.configureSelf) ? api.get<SelfEnrolmentSettings>(`/api/course/courses/${c}/self-enrolment`) : null,
    ]);
    return { access, editable: { details, settings, prerequisites: prerequisites.prerequisites, categories, courses: coursesOf(categories), self } };
  }, [shortname]);

  if (!page.data) return page.error ? <LoadFailed title={t('courseSettings.loadFailed')} error={page.error} /> : <p className="muted">{t('common.loading')}</p>;
  const { editable } = page.data;
  return (
    <div className={`c${courseColor(shortname)} settings-page admin-page`}>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / {t('course.settings')}
      </p>
      <h1>{t('course.settings')}</h1>
      {!editable ? (
        <p className="alert warn">{t('courseSettings.noRight')}</p>
      ) : (
        <>
          <GeneralSettings key={shortname} details={editable.details} categories={editable.categories} />
          <Prerequisites course={shortname} current={editable.prerequisites} courses={editable.courses.filter((x) => x.shortname !== shortname)} />
          <Credits course={shortname} current={editable.settings.credits} />
          <Approval settings={editable.settings} onChange={page.reload} />
          {editable.self && <SelfEnrolment course={shortname} current={editable.self} />}
          <CompletionCriteriaCard course={shortname} courses={editable.courses.map((x) => x.shortname)} />
          <EnrolmentMethods course={shortname} />
        </>
      )}
    </div>
  );
}

/** One settings card: its own notice and error, so a failure in one card does not hide the others. */
function useSaver() {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  async function save(action: () => Promise<unknown>, done: string) {
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(done);
    } catch (e) {
      setError(e);
    }
  }
  const status: ReactNode = (
    <>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />
    </>
  );
  return { save, status };
}

function Prerequisites({ course, current, courses }: { course: string; current: string[]; courses: { shortname: string; fullname: string }[] }) {
  const [chosen, setChosen] = useState(current);
  const { save, status } = useSaver();
  function submit(e: FormEvent) {
    e.preventDefault();
    save(() => api.put(`/api/advising/courses/${encodeURIComponent(course)}/prerequisites`, { prerequisites: chosen }), t('courseSettings.prerequisitesSaved'));
  }
  return (
    <form className="card" onSubmit={submit} aria-labelledby="prerequisites-title">
      <h2 id="prerequisites-title">{t('courseSettings.prerequisites')}</h2>
      <p className="muted">{t('courseSettings.prerequisitesHint')}</p>
      {status}
      {courses.length === 0 ? (
        <p className="muted">{t('courseSettings.noOtherCourses')}</p>
      ) : (
        <fieldset className="choice-list">
          <legend className="sr-only">{t('courseSettings.prerequisites')}</legend>
          {courses.map((c) => (
            <label key={c.shortname} className="inline">
              <input type="checkbox" checked={chosen.includes(c.shortname)} onChange={() => setChosen((list) => toggled(list, c.shortname))} />{' '}
              <strong>{c.shortname}</strong> {c.fullname}
            </label>
          ))}
        </fieldset>
      )}
      <button type="submit">{t('courseSettings.savePrerequisites')}</button>
    </form>
  );
}

function Credits({ course, current }: { course: string; current: number | null }) {
  const [credits, setCredits] = useState(current === null ? '' : String(current));
  const { save, status } = useSaver();
  function submit(e: FormEvent) {
    e.preventDefault();
    save(() => api.put(`/api/advising/courses/${encodeURIComponent(course)}/credits`, { credits: Number(credits) }), t('courseSettings.creditsSaved'));
  }
  return (
    <form className="card" onSubmit={submit} aria-labelledby="credits-title">
      <h2 id="credits-title">{t('courseSettings.credits')}</h2>
      <p className="muted">{t('courseSettings.creditsHint')}</p>
      {status}
      <label>
        {t('courseSettings.credits')}
        <input type="number" min={1} max={60} step={1} value={credits} onChange={(e) => setCredits(e.target.value)} required />
      </label>
      <button type="submit">{t('courseSettings.saveCredits')}</button>
    </form>
  );
}

function Approval({ settings, onChange }: { settings: CourseApprovalSettings; onChange: () => void }) {
  const [required, setRequired] = useState(settings.approvalRequired);
  const { save, status } = useSaver();
  function change(value: boolean) {
    setRequired(value);
    save(async () => {
      await api.put(`/api/advising/courses/${encodeURIComponent(settings.course)}/approval`, { required: value });
      onChange();
    }, value ? t('course.approvalOn') : t('course.approvalOff'));
  }
  return (
    <section className="card" aria-labelledby="approval-title">
      <h2 id="approval-title">{t('courseSettings.approval')}</h2>
      {status}
      <label className="inline">
        <input type="checkbox" checked={required} onChange={(e) => change(e.target.checked)} /> {t('course.approvalToggle')}
      </label>
    </section>
  );
}

function SelfEnrolment({ course, current }: { course: string; current: SelfEnrolmentSettings }) {
  const [enabled, setEnabled] = useState(current.enabled);
  const [key, setKey] = useState(current.enrolmentKey ?? '');
  const [max, setMax] = useState(String(current.maxEnrolled));
  const { save, status } = useSaver();
  function submit(e: FormEvent) {
    e.preventDefault();
    // PUT replaces every setting, so the ones this form does not show are sent back as they were.
    const body = { ...current, enabled, enrolmentKey: key, maxEnrolled: Number(max) };
    save(() => api.put(`/api/course/courses/${encodeURIComponent(course)}/self-enrolment`, body), t('courseSettings.selfSaved'));
  }
  return (
    <form className="card" onSubmit={submit} aria-labelledby="self-title">
      <h2 id="self-title">{t('courseSettings.self')}</h2>
      {status}
      <label className="inline">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> {t('courseSettings.selfEnabled')}
      </label>
      <label>
        {t('courseSettings.key')}
        <input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
      </label>
      <label>
        {t('courseSettings.max')}
        <input type="number" min={0} step={1} value={max} onChange={(e) => setMax(e.target.value)} required />
      </label>
      <button type="submit">{t('courseSettings.saveSelf')}</button>
    </form>
  );
}


/** The course's enrolment methods and whether each is on (REQ-CRS-03), as Moodle's "Enrolment methods" page lists them. */
function EnrolmentMethods({ course }: { course: string }) {
  const { data, error } = useLoad(() => api.get<EnrolmentMethodView[]>(`/api/course/courses/${encodeURIComponent(course)}/enrolment-methods`), [course]);
  return (
    <section className="card" aria-labelledby="methods-title">
      <h2 id="methods-title">{t('courseSettings.methods')}</h2>
      <ErrorBox error={error} />
      {data && (
        <ul className="plain-list" data-testid="enrolment-methods">
          {data.map((m) => (
            <li key={m.method}>
              <strong>{t(`method.${m.method}`)}</strong> · {m.enabled ? t('courseSettings.methodOn') : t('courseSettings.methodOff')} ·{' '}
              {t('courseSettings.defaultRole', { role: t(`role.${m.defaultRole}`) })}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Moodle's "Edit course settings": everything set when the course was added, changed later (REQ-CRS-01, -02, -12..15). */
function GeneralSettings({ details, categories }: { details: CourseDetails; categories: CategoryView[] }) {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const categoryId = String(details.course.categoryId ?? categories.find((c) => c.courses.some((x) => x.shortname === details.course.shortname))?.id ?? '');
  return (
    <details className="card general-settings" open>
      <summary>
        <h2>{t('courseForm.edit')}</h2>
      </summary>
      {saved && <Notice>{t('courseForm.saved')}</Notice>}
      <CourseForm
        initial={courseFormOf(details, categoryId)}
        categories={categories}
        isNew={false}
        submitLabel={t('courseForm.save')}
        onSubmit={async (body) => {
          setSaved(false);
          const course = await api.put<{ shortname: string }>(`/api/course/courses/${encodeURIComponent(details.course.shortname)}`, body);
          setSaved(true);
          forgetCourseLanguage(details.course.shortname);
          if (course.shortname !== details.course.shortname) navigate(`/courses/${encodeURIComponent(course.shortname)}/settings`, { replace: true });
        }}
      />
    </details>
  );
}
