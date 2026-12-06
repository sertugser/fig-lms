import { Link } from 'react-router-dom';
import type { Assignment } from '../api';
import { dueState } from '../due';
import { dateTime, duration, isSet } from '../format';
import { locale, t } from '../i18n';
import { Badge } from './badge';

/** The due date and the cut-off of an assignment, in one line. */
export const dates = (a: Assignment) =>
  [
    isSet(a.dueDate) ? t('course.dueOn', { date: dateTime(a.dueDate) }) : t('course.noDueDate'),
    isSet(a.cutoffDate) ? t('course.cutoffOn', { date: dateTime(a.cutoffDate) }) : t('course.noCutoff'),
  ].join(' · ');

export function NextUp({ assignment: a, now, showDates = true }: { assignment: Assignment; now: Date; showDates?: boolean }) {
  const seconds = (new Date(a.dueDate ?? now).getTime() - now.getTime()) / 1000;
  return (
    <article className="next-up">
      <p className="next-up-when">{t('course.dueIn', { time: duration(seconds) })}</p>
      <h3>
        <Link to={`/assignments/${a.id}`} className="stretched">
          {a.name}
        </Link>
      </h3>
      {showDates && <p className="muted">{dates(a)}</p>}
    </article>
  );
}

export function DueRow({ assignment: a, now, showDates = true }: { assignment: Assignment; now: Date; showDates?: boolean }) {
  const state = dueState(a, now);
  return (
    <li className={`due-row is-${state}`}>
      <DateLeaf iso={a.dueDate} />
      <div className="due-words">
        {a.available ? (
          <Link to={`/assignments/${a.id}`} className="stretched">
            {a.name}
          </Link>
        ) : (
          <span className="due-name">{a.name}</span>
        )}
        {!a.available && <span className="muted">{t('course.notAvailable', { info: a.availabilityInfo })}</span>}
        {showDates && <span className="muted">{dates(a)}</span>}
      </div>
      {state === 'closed' && <Badge>{t('course.cutoffPassed')}</Badge>}
      {state === 'past' && <Badge tone="danger">{t('course.pastDue')}</Badge>}
    </li>
  );
}

/** The due day as a calendar leaf; the full date is written next to it, so this is decoration. */
export function DateLeaf({ iso }: { iso: string | null }) {
  const date = isSet(iso) ? new Date(iso) : null;
  return (
    <span className="date-leaf" aria-hidden="true">
      {date && <span>{date.toLocaleDateString(locale(), { month: 'short' })}</span>}
      <b>{date ? date.getDate() : '–'}</b>
    </span>
  );
}
