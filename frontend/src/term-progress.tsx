import type { CourseSummary } from './api';
import type { CourseTime } from './course-view';
import { isSet } from './format';

const MAX_TICKS = 30;

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function termMonths(c: CourseSummary): string {
  const month = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  if (!isSet(c.startdate)) return '';
  return isSet(c.enddate) ? `${month(c.startdate)} – ${month(c.enddate)}` : `From ${month(c.startdate)}`;
}

export function TermProgress({ time }: { time: CourseTime }) {
  if (time.phase === 'undated') return <span className="progress quiet">No term dates</span>;
  if (time.phase === 'upcoming') {
    return <span className="progress quiet">Starts in {plural(time.daysUntilStart, 'day')}</span>;
  }
  if (time.phase === 'ended') return <span className="progress quiet">Ended</span>;
  return (
    <span className="progress">
      <span className="progress-week">
        <b>Week {time.week}</b>
        {time.weeks !== null && ` of ${time.weeks}`}
      </span>
      {time.weeks !== null && <Ruler week={time.week} weeks={time.weeks} />}
      <span className="progress-note">
        {time.percent === null || time.daysLeft === null
          ? 'No end date'
          : `${time.percent}% of the term has passed · ${plural(time.daysLeft, 'day')} left`}
      </span>
    </span>
  );
}

function Ruler({ week, weeks }: { week: number; weeks: number }) {
  if (weeks > MAX_TICKS) {
    return (
      <span className="ruler bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${week / weeks})` }} />
      </span>
    );
  }
  return (
    <span className="ruler" aria-hidden="true">
      {Array.from({ length: weeks }, (_, i) => (
        <span key={i} className={i + 1 < week ? 'is-past' : i + 1 === week ? 'is-now' : undefined} />
      ))}
    </span>
  );
}
