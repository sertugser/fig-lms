import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type GradeItem, type GraderReport, type UserReport } from '../api';
import { EmptyTrayArt } from '../art';
import { CAN, courseAccess, has } from '../capabilities';
import { Badge } from '../components/badge';
import { GroupFilter, groupQuery } from '../components/group-filter';
import { courseColor } from '../course-view';
import { grade } from '../format';
import { Meter } from '../grade-meter';
import { gradeView } from '../grade-view';
import { LoadFailed } from '../load-failed';
import { useSession } from '../session';
import { t } from '../i18n';
import { plural } from '../plural';
import { useLoad } from '../ui';

/** The student's own grades (user report, REQ-GRD-06/07) or every student's (grader report, REQ-GRD-08). FLOW-02. */
export default function Grades() {
  const { shortname = '' } = useParams();
  const { me } = useSession();
  const [group, setGroup] = useState<number | null>(null);
  const { data, error } = useLoad(async () => {
    const access = await courseAccess(shortname);
    const c = encodeURIComponent(shortname);
    if (has(access, CAN.viewAllGrades)) {
      return { grader: await api.get<GraderReport>(`/api/grading/courses/${c}/report${groupQuery(group)}`) };
    }
    return { user: await api.get<UserReport>(`/api/grading/courses/${c}/users/${encodeURIComponent(me!.username)}`) };
  }, [shortname, me?.username, group]);
  if (!data) return error ? <LoadFailed title={t('grades.loadFailed')} error={error} /> : <GradesSkeleton />;
  return (
    <div className={`c${courseColor(shortname)}`}>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / {t('common.grades')}
      </p>
      {data.user && <UserGrades report={data.user} />}
      {data.grader && (
        <>
          <div className="actions">
            <Link className="button secondary" to={`/courses/${shortname}/gradebook`}>
              {t('gradebook.title')}
            </Link>
            <GroupFilter course={shortname} value={group} onChange={setGroup} />
          </div>
          <GraderGrades report={data.grader} />
        </>
      )}
    </div>
  );
}

/** "How am I doing in this course?": the total first, then each item with its bar. */
function UserGrades({ report }: { report: UserReport }) {
  return (
    <>
      <header className="hero grade-hero">
        <h1>{t('grades.title', { name: report.fullName })}</h1>
        <p className="grade-total">
          <span>{t('grades.total')}</span>
          <b data-testid="course-total">{report.totalHidden ? '–' : grade(report.total)}</b>
        </p>
      </header>
      {report.items.length === 0 && <NothingYet text={t('grades.noItems')} />}
      <table data-testid="user-report" className="grade-list" role="table" hidden={report.items.length === 0}>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader">{t('grades.item')}</th>
            <th role="columnheader">{t('grades.weight')}</th>
            <th role="columnheader">{t('common.grade')}</th>
            <th role="columnheader">{t('grades.range')}</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {report.items.map((i) => (
            <GradeRow key={i.id} item={i} />
          ))}
        </tbody>
      </table>
    </>
  );
}

function GradeRow({ item }: { item: GradeItem }) {
  const look = gradeView(item.grade, item.gradeMax, item.gradePass);
  return (
    <tr role="row" className={look.verdict === 'below' ? 'below' : undefined}>
      <td role="cell" className="item-name">
        {item.name}
      </td>
      <td role="cell" className="item-weight" data-label={t('grades.weight')}>
        {+item.weight.toFixed(2)}
      </td>
      <td role="cell" className="item-grade">
        <span className="score">{grade(item.grade)}</span>
        <Meter look={look} />
        {look.verdict && (
          <Badge tone={look.verdict === 'passed' ? 'success' : 'danger'}>{look.verdict === 'passed' ? t('grades.passed') : t('grades.below')}</Badge>
        )}
      </td>
      <td role="cell" className="item-range" data-label={t('grades.range')}>
        0–{item.gradeMax}
      </td>
    </tr>
  );
}

/** "Who has which grade?": every student against every item. */
function GraderGrades({ report }: { report: GraderReport }) {
  const rows = report.students.map((s) => ({
    student: s,
    cells: report.items.map((item) => {
      const value = s.items.find((i) => i.id === item.id)?.grade ?? null;
      return { id: item.id, value, below: gradeView(value, item.gradeMax, item.gradePass).verdict === 'below' };
    }),
  }));
  const anyBelow = rows.some((r) => r.cells.some((c) => c.below));
  return (
    <>
      <h1>{t('grades.grader')}</h1>
      <p className="muted">
        {plural(report.students.length, 'student')} · {plural(report.items.length, 'gradeItem')}
        {anyBelow && t('grades.markedBelow')}
      </p>
      {report.students.length === 0 && <NothingYet text={t('grades.noStudents')} />}
      <div className="scroll" role="region" aria-label={t('grades.everyStudent')} tabIndex={0} hidden={report.students.length === 0}>
        <table data-testid="grader-report" className="grader">
          <thead>
            <tr>
              <th>{t('common.student')}</th>
              {report.items.map((i) => (
                <th key={i.id}>{i.name}</th>
              ))}
              <th>{t('grades.total')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ student: s, cells }) => (
              <tr key={s.username} data-testid={`grades-${s.username}`}>
                <td>{s.fullName}</td>
                {cells.map((c) => (
                  <td key={c.id}>
                    <span className={c.below ? 'mark' : undefined}>{grade(c.value)}</span>
                    {c.below && <span className="sr-only">{t('grades.belowSr')}</span>}
                  </td>
                ))}
                <td className="total">{grade(s.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function NothingYet({ text }: { text: string }) {
  return (
    <section className="state">
      <EmptyTrayArt />
      <p>{text}</p>
    </section>
  );
}

function GradesSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        {t('common.loading')}
      </p>
      <div aria-hidden="true">
        <div className="hero grade-hero">
          <span className="bone wide" />
          <span className="bone" />
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="card">
            <span className="bone wide" />
            <span className="bone" />
          </div>
        ))}
      </div>
    </>
  );
}
