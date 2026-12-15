import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type ActivitySummary, type Assignment, type CalendarEntry, type CalendarOptions, type CourseSummary } from '../api';
import { EmptyCalendarArt } from '../art';
import {
  byDay,
  dayKey,
  defaultStart,
  entryEventsOf,
  eventsOf,
  filterOf,
  gridWindow,
  inMonth,
  monthGrid,
  monthOf,
  quizEventsOf,
  shiftMonth,
  sortEvents,
  type CalendarEvent,
  type EventFilter,
  type Month,
} from '../calendar-view';
import { toggled } from '../admin-view';
import { EventDialog } from '../components/event-dialog';
import { courseColor } from '../course-view';
import { dateTime } from '../format';
import { locale, t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { Notice, useLoad } from '../ui';

const SHOWN_PER_DAY = 2;
const FILTERS: EventFilter[] = ['activities', 'USER', 'COURSE', 'SITE'];

/**
 * Moodle's calendar (REQ-CAL-01..03): assignment and quiz dates of the user's courses, and the user, course and site
 * events, by month. Everyone adds their own events; teachers add course events, the administrator site events.
 */
export default function Calendar() {
  const [month, setMonth] = useState<Month>(() => monthOf(new Date()));
  const activities = useLoad(async () => {
    const courses = await api.get<CourseSummary[]>('/api/course/my-courses');
    const lists = await Promise.all(
      courses.map((c) =>
        Promise.all([
          api.get<Assignment[]>(`/api/assignment/courses/${encodeURIComponent(c.shortname)}/assignments`),
          api.get<ActivitySummary[]>(`/api/activity/courses/${encodeURIComponent(c.shortname)}/activities`),
        ]),
      ),
    );
    return [...eventsOf(lists.flatMap(([a]) => a)), ...quizEventsOf(lists.flatMap(([, b]) => b))];
  }, []);
  const range = gridWindow(month);
  const entries = useLoad(
    () => api.get<CalendarEntry[]>(`/api/calendar/events?from=${range.from.toISOString()}&to=${range.to.toISOString()}`),
    [month.year, month.month],
  );
  const options = useLoad(() => api.get<CalendarOptions>('/api/calendar/options'), []);
  const [shown, setShown] = useState<EventFilter[]>(FILTERS);
  const [dialog, setDialog] = useState<{ entry: CalendarEntry | null; start: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const all = useMemo(
    () => sortEvents([...(activities.data ?? []), ...entryEventsOf(entries.data ?? [])]).filter((e) => shown.includes(filterOf(e.kind))),
    [activities.data, entries.data, shown],
  );
  if (!activities.data) return activities.error ? <LoadFailed title={t('calendar.loadFailed')} error={activities.error} /> : <p className="muted">{t('common.loading')}</p>;

  const title = new Date(month.year, month.month, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  const events = inMonth(all, month);
  const openNew = (day: Date) => setDialog({ entry: null, start: defaultStart(day) });
  const openEvent = (e: CalendarEvent) => e.entry && setDialog({ entry: e.entry, start: '' });
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t('calendar.title')}</h1>
          <p className="muted">{t('calendar.leadEvents')}</p>
        </div>
        <button type="button" onClick={() => openNew(new Date())} data-testid="new-event">
          {t('event.new')}
        </button>
      </header>
      {notice && <Notice>{notice}</Notice>}
      {entries.error != null && <LoadFailed title={t('calendar.loadFailed')} error={entries.error} />}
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
      <div className="tag-filter calendar-filters" role="group" aria-label={t('calendar.show')}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={shown.includes(f) ? `chip-button is-on filter-${f.toLowerCase()}` : 'chip-button'}
            aria-pressed={shown.includes(f)}
            onClick={() => setShown((s) => toggled(s, f))}
          >
            {t(`calendar.filter.${f}`)}
          </button>
        ))}
      </div>
      <MonthGrid month={month} events={events} onDay={openNew} onEvent={openEvent} />
      <EventList events={events} title={title} onEvent={openEvent} />
      <EventDialog
        open={dialog != null}
        options={options.data}
        entry={dialog?.entry ?? null}
        start={dialog?.start ?? defaultStart(new Date())}
        onClose={() => setDialog(null)}
        onSaved={(message) => {
          setDialog(null);
          setNotice(message);
          entries.reload();
        }}
      />
    </>
  );
}

const chipClass = (e: CalendarEvent) =>
  e.course && (e.kind === 'due' || e.kind === 'cutoff' || e.kind === 'quizOpen' || e.kind === 'quizClose' || e.kind === 'COURSE')
    ? `chip c${courseColor(e.course)} is-${e.kind.toLowerCase()}`
    : `chip is-${e.kind.toLowerCase()}`;

/** The month as a grid. It repeats the list below for sighted users, so screen readers skip it; a click on a day adds an event. */
function MonthGrid({ month, events, onDay, onEvent }: { month: Month; events: CalendarEvent[]; onDay: (day: Date) => void; onEvent: (e: CalendarEvent) => void }) {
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
        const classes = ['day', 'is-clickable', current ? '' : 'other', key === today ? 'is-today' : ''].filter(Boolean).join(' ');
        return (
          <div key={key} className={classes} onClick={() => onDay(date)} data-day={key}>
            <span className="day-number">{date.getDate()}</span>
            {here.slice(0, SHOWN_PER_DAY).map((e) => (
              <span
                key={e.key}
                className={chipClass(e)}
                onClick={(click) => {
                  if (e.entry) {
                    click.stopPropagation();
                    onEvent(e);
                  }
                }}
              >
                {e.course ? `${e.course} ` : ''}
                {e.name}
              </span>
            ))}
            {here.length > SHOWN_PER_DAY && <span className="chip more">{t('calendar.more', { n: here.length - SHOWN_PER_DAY })}</span>}
          </div>
        );
      })}
    </div>
  );
}

function kindText(e: CalendarEvent): string {
  switch (e.kind) {
    case 'due':
      return t('calendar.due');
    case 'cutoff':
      return t('calendar.cutoff');
    case 'quizOpen':
      return t('calendar.quizOpens');
    case 'quizClose':
      return t('calendar.quizCloses');
    default:
      return t(`event.type.${e.kind}`);
  }
}

function EventList({ events, title, onEvent }: { events: CalendarEvent[]; title: string; onEvent: (e: CalendarEvent) => void }) {
  return (
    <section aria-labelledby="calendar-list">
      <h2 id="calendar-list">{t('calendar.thisMonth', { month: title })}</h2>
      {events.length === 0 ? (
        <section className="state">
          <EmptyCalendarArt />
          <p className="muted">{t('calendar.nothingEvents')}</p>
        </section>
      ) : (
        <ul className="due-list calendar-list" data-testid="calendar-list">
          {events.map((e) => (
            <li key={e.key} className={`due-row ${e.course ? `c${courseColor(e.course)}` : ''} kind-${e.kind.toLowerCase()}`}>
              <span className="date-leaf" aria-hidden="true">
                <span>{e.at.toLocaleDateString(locale(), { month: 'short' })}</span>
                <b>{e.at.getDate()}</b>
              </span>
              <div className="due-words">
                {e.link ? (
                  <Link to={e.link} className="stretched">
                    {e.course} · {e.name}
                  </Link>
                ) : (
                  <button type="button" className="link stretched event-link" onClick={() => onEvent(e)}>
                    {e.course ? `${e.course} · ` : ''}
                    {e.name}
                  </button>
                )}
                <span className="muted">
                  {kindText(e)} · {dateTime(e.at.toISOString())}
                  {e.end && ` – ${dateTime(e.end.toISOString())}`}
                  {e.entry?.location && ` · ${e.entry.location}`}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
