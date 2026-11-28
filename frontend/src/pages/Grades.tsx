import { Link, useParams } from 'react-router-dom';
import { api, type GraderReport, type UserReport } from '../api';
import { CAN, courseAccess, has } from '../capabilities';
import { grade } from '../format';
import { useSession } from '../session';
import { Loading, useLoad } from '../ui';

/** The student's own grades (user report, REQ-GRD-06/07) or every student's (grader report, REQ-GRD-08). FLOW-02. */
export default function Grades() {
  const { shortname = '' } = useParams();
  const { me } = useSession();
  const { data, error } = useLoad(async () => {
    const access = await courseAccess(shortname);
    const c = encodeURIComponent(shortname);
    if (has(access, CAN.viewAllGrades)) {
      return { grader: await api.get<GraderReport>(`/api/grading/courses/${c}/report`) };
    }
    return { user: await api.get<UserReport>(`/api/grading/courses/${c}/users/${encodeURIComponent(me!.username)}`) };
  }, [shortname, me?.username]);
  if (!data) return <Loading error={error} />;
  return (
    <>
      <p className="crumbs">
        <Link to={`/courses/${shortname}`}>{shortname}</Link> / Grades
      </p>
      {data.user && <UserGrades report={data.user} />}
      {data.grader && <GraderGrades report={data.grader} />}
    </>
  );
}

function UserGrades({ report }: { report: UserReport }) {
  return (
    <>
      <h1>Grades: {report.fullName}</h1>
      <table data-testid="user-report">
        <thead>
          <tr>
            <th>Grade item</th>
            <th>Weight</th>
            <th>Grade</th>
            <th>Range</th>
          </tr>
        </thead>
        <tbody>
          {report.items.map((i) => (
            <tr key={i.id}>
              <td>{i.name}</td>
              <td>{+i.weight.toFixed(2)}</td>
              <td>{grade(i.grade)}</td>
              <td>0–{i.gradeMax}</td>
            </tr>
          ))}
          <tr className="total">
            <td>Course total</td>
            <td />
            <td data-testid="course-total">{report.totalHidden ? '–' : grade(report.total)}</td>
            <td />
          </tr>
        </tbody>
      </table>
    </>
  );
}

function GraderGrades({ report }: { report: GraderReport }) {
  return (
    <>
      <h1>Grader report</h1>
      <table data-testid="grader-report">
        <thead>
          <tr>
            <th>Student</th>
            {report.items.map((i) => (
              <th key={i.id}>{i.name}</th>
            ))}
            <th>Course total</th>
          </tr>
        </thead>
        <tbody>
          {report.students.map((s) => (
            <tr key={s.username} data-testid={`grades-${s.username}`}>
              <td>{s.fullName}</td>
              {report.items.map((item) => (
                <td key={item.id}>{grade(s.items.find((i) => i.id === item.id)?.grade ?? null)}</td>
              ))}
              <td className="total">{grade(s.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
