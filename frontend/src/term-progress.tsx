import type { CourseSummary } from './api';
import type { CourseTime } from './course-view';
import { isSet } from './format';
import { locale, t } from './i18n';
import { plural } from './plural';

export { plural };

const MAX_TICKS = 30;

export function termMonths(c: Pick<CourseSummary, 'startdate' | 'enddate'>): string {
  const month = (iso: string) => new Date(iso).toLocaleDateString(locale(), { month: 'short', year: 'numeric' });
  if (!isSet(c.startdate)) return '';
  return isSet(c.enddate) ? `${month(c.startdate)} – ${month(c.enddate)}` : t('term.from', { month: month(c.startdate) });
}

export function TermProgress({ time }: { time: CourseTime }) {
  if (time.phase === 'undated') return <span className="progress quiet">{t('term.noDates')}</span>;
  if (time.phase === 'upcoming') {
    return <span className="progress quiet">{t('term.startsIn', { days: plural(time.daysUntilStart, 'day') })}</span>;
  }
  if (time.phase === 'ended') return <span className="progress quiet">{t('term.ended')}</span>;
  return (
    <span className="progress">
      <span className="progress-week">
        <b>{t('term.week', { n: time.week })}</b>
        {time.weeks !== null && t('term.of', { n: time.weeks })}
      </span>
      {time.weeks !== null && <Ruler week={time.week} weeks={time.weeks} />}
      <span className="progress-note">
        {time.percent === null || time.daysLeft === null
          ? t('term.noEnd')
          : t('term.passed', { percent: time.percent, days: plural(time.daysLeft, 'day') })}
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
