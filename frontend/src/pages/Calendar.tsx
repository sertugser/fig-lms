import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Assignment, type CourseSummary } from '../api';
import { EmptyCalendarArt } from '../art';
import { byDay, dayKey, eventsOf, inMonth, monthGrid, monthOf, shiftMonth, type CalendarEvent, type Month } from '../calendar-view';
import { courseColor } from '../course-view';
import { dateTime } from '../format';
import { locale, t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { useLoad } from '../ui';

const SHOWN_PER_DAY = 2;

/** Every due date and cut-off of the user's courses by month (Moodle's calendar, for assignments). */
export default function Calendar() {
  const { data, error } = useLoad(async () => {
    const courses = await api.get<CourseSummary[]>('/api/course/my-courses');
    const lists = await Promise.all(
      courses.map((c) => api.get<Assignment[]>(`/api/assignment/courses/${encodeURIComponent(c.shortname)}/assignments`)),
    );
    return eventsOf(lists.flat());
  }, []);
  const [month, setMonth] = useState<Month>(() => monthOf(new Date()));
  if (!data) return error ? <LoadFailed title={t('calendar.loadFailed')} error={error} /> : <p className="muted">{t('common.loading')}</p>;

  const title = new Date(month.year, month.month, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  const events = inMonth(data, month);
  return (
    <>
      <h1>{t('calendar.title')}</h1>
      <p className="muted">{t('calendar.lead')}</p>
      <div className="calendar-bar">
        <button type="button" className="secondary small" aria-label={t('calendar.previous')} onClick={() => setMonth((m) => shiftMonth(m, -1))}>
          ‹
        </button>
        <h2 aria-live="polite">{title}</h2>
        <button type="button" className="secondary small" aria-label={t('calendar.next')} onClick={() => setMonth((m) => shiftMonth(m, 1))}>
          ›
        </button>
        <button type="button" className="quiet small" onClick={() => setMonth(monthOf(new Date()))}>
          {t('calendar.today')}
        </button>
      </div>
      <MonthGrid month={month} events={events} />
      <EventList events={events} title={title} />
    </>
  );
}

/** The month as a grid. It repeats the list below for sighted users, so screen readers skip it. */
function MonthGrid({ month, events }: { month: Month; events: CalendarEvent[] }) {
  const days = byDay(events);
  const today = dayKey(new Date());
  const weekdays = monthGrid(month)
    .slice(0, 7)
    .map(({ date }) => date.toLocaleDateString(locale(), { weekday: 'short' }));
  return (
    <div className="month" aria-hidden="true">
      {weekdays.map((w) => (
        <span key={w} className="weekday">
          {w}
        </span>
      ))}
      {monthGrid(month).map(({ date, inMonth: current }) => {
        const key = dayKey(date);
        const here = days.get(key) ?? [];
        const classes = ['day', current ? '' : 'other', key === today ? 'is-today' : ''].filter(Boolean).join(' ');
        return (
          <div key={key} className={classes}>
            <span className="day-number">{date.getDate()}</span>
            {here.slice(0, SHOWN_PER_DAY).map((e) => (
              <span key={`${e.assignmentId}-${e.kind}`} className={`chip c${courseColor(e.course)} is-${e.kind}`}>
                {e.course} {e.name}
              </span>
            ))}
            {here.length > SHOWN_PER_DAY && <span className="chip more">{t('calendar.more', { n: here.length - SHOWN_PER_DAY })}</span>}
          </div>
        );
      })}
    </div>
  );
}

function EventList({ events, title }: { events: CalendarEvent[]; title: string }) {
  return (
    <section aria-labelledby="calendar-list">
      <h2 id="calendar-list">{t('calendar.thisMonth', { month: title })}</h2>
      {events.length === 0 ? (
        <section className="state">
          <EmptyCalendarArt />
          <p className="muted">{t('calendar.nothing')}</p>
        </section>
      ) : (
        <ul className="due-list calendar-list">
          {events.map((e) => (
            <li key={`${e.assignmentId}-${e.kind}`} className={`due-row c${courseColor(e.course)}`}>
              <span className="date-leaf" aria-hidden="true">
                <span>{e.at.toLocaleDateString(locale(), { month: 'short' })}</span>
                <b>{e.at.getDate()}</b>
              </span>
              <div className="due-words">
                <Link to={`/assignments/${e.assignmentId}`} className="stretched">
                  {e.course} · {e.name}
                </Link>
                <span className="muted">
                  {e.kind === 'due' ? t('calendar.due') : t('calendar.cutoff')} · {dateTime(e.at.toISOString())}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
