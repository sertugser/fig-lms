import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api, type CalendarEntry, type CalendarEntryType, type CalendarOptions } from '../api';
import { minutesBetween } from '../calendar-view';
import { CloseIcon } from '../art';
import { dateTime, fromLocalInput, toLocalInput } from '../format';
import { t } from '../i18n';
import { ErrorBox } from '../ui';

/**
 * Adding, showing, changing and deleting a calendar event (REQ-CAL-01..03), Moodle's "New event" form: the type the
 * caller may add (user; course where they manage entries; site for the administrator), when, how long, where, and an
 * optional weekly repeat.
 */
export function EventDialog({
  open,
  options,
  entry,
  start,
  onClose,
  onSaved,
}: {
  open: boolean;
  options: CalendarOptions | null;
  /** An existing event to show and edit; null to add one. */
  entry: CalendarEntry | null;
  /** The default start of a new event, as a datetime-local value. */
  start: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [editing, setEditing] = useState(entry == null);
  const [error, setError] = useState<unknown>(null);
  const [type, setType] = useState<CalendarEntryType>('USER');
  const [course, setCourse] = useState('');
  const [name, setName] = useState('');
  const [from, setFrom] = useState(start);
  const [until, setUntil] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [repeat, setRepeat] = useState(false);
  const [repeats, setRepeats] = useState(4);
  const [series, setSeries] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setEditing(entry == null);
    setSeries(false);
    setRepeat(false);
    setRepeats(4);
    setType(entry?.type ?? 'USER');
    setCourse(entry?.course ?? options?.courses[0]?.shortname ?? '');
    setName(entry?.name ?? '');
    setFrom(entry ? toLocalInput(entry.start) : start);
    setUntil(entry && entry.durationMinutes > 0 ? toLocalInput(entry.end) : '');
    setLocation(entry?.location ?? '');
    setDescription(entry?.description ?? '');
  }, [open, entry, start]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const minutes = minutesBetween(from, until);
    if (minutes == null) {
      setError(new Error(t('event.endBeforeStart')));
      return;
    }
    const body = {
      type,
      course: type === 'COURSE' ? course : null,
      name,
      description,
      location,
      start: fromLocalInput(from),
      durationMinutes: minutes,
      repeats: entry == null && repeat ? repeats : undefined,
    };
    try {
      if (entry) {
        await api.put(`/api/calendar/events/${entry.id}?series=${series}`, { ...body, type: undefined, course: undefined });
        onSaved(t('event.saved'));
      } else {
        await api.post('/api/calendar/events', body);
        onSaved(repeat ? t('event.addedSeries', { n: repeats }) : t('event.added'));
      }
    } catch (err) {
      setError(err);
    }
  }

  async function remove(all: boolean) {
    if (!entry || !window.confirm(all ? t('event.confirmDeleteSeries', { n: entry.seriesSize }) : t('event.confirmDelete', { name: entry.name }))) return;
    setError(null);
    try {
      await api.delete(`/api/calendar/events/${entry.id}?series=${all}`);
      onSaved(t('event.deleted'));
    } catch (err) {
      setError(err);
    }
  }

  const types = typesFor(options);
  return (
    <dialog ref={dialog} className="sheet modal event-dialog" aria-labelledby={title} onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()}>
      <div className="sheet-head">
        <h2 id={title}>{dialogTitle(entry, editing)}</h2>
        <button type="button" className="quiet icon-only" aria-label={t('common.close')} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <ErrorBox error={error} />
      {open && entry && !editing && <EventDetails entry={entry} onEdit={() => setEditing(true)} onDelete={remove} />}
      {open && editing && (
        <form onSubmit={save} className="event-form" data-testid="event-form">
          {entry == null && types.length > 1 && (
            <label>
              {t('event.typeLabel')}
              <select value={type} onChange={(e) => setType(e.target.value as CalendarEntryType)}>
                {types.map((ty) => (
                  <option key={ty} value={ty}>
                    {t(`event.type.${ty}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {entry == null && type === 'COURSE' && (
            <label>
              {t('event.course')}
              <select value={course} onChange={(e) => setCourse(e.target.value)}>
                {options?.courses.map((c) => (
                  <option key={c.shortname} value={c.shortname}>
                    {c.shortname} · {c.fullname}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t('event.name')}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} required />
          </label>
          <div className="grid2">
            <label>
              {t('event.start')}
              <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} required />
            </label>
            <label>
              {t('event.until')}
              <input type="datetime-local" value={until} min={from} onChange={(e) => setUntil(e.target.value)} />
            </label>
          </div>
          <label>
            {t('event.location')}
            <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={255} />
          </label>
          <label>
            {t('event.description')}
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={10000} />
          </label>
          {entry == null && (
            <div className="inline-form">
              <label className="inline">
                <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> {t('event.repeat')}
              </label>
              {repeat && (
                <label>
                  {t('event.repeats')}
                  <input type="number" min={2} max={52} value={repeats} onChange={(e) => setRepeats(Number(e.target.value))} />
                </label>
              )}
            </div>
          )}
          {entry && entry.seriesSize > 1 && (
            <label className="inline">
              <input type="checkbox" checked={series} onChange={(e) => setSeries(e.target.checked)} /> {t('event.applySeries', { n: entry.seriesSize })}
            </label>
          )}
          <div className="actions">
            <button type="submit">{t('event.save')}</button>
            <button type="button" className="secondary" onClick={() => (entry ? setEditing(false) : onClose())}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

/** The types the caller may add: user always, course where they manage entries, site for the administrator. */
function typesFor(options: CalendarOptions | null): CalendarEntryType[] {
  const types: CalendarEntryType[] = ['USER'];
  if ((options?.courses.length ?? 0) > 0) types.push('COURSE');
  if (options?.site) types.push('SITE');
  return types;
}

function EventDetails({ entry, onEdit, onDelete }: { entry: CalendarEntry; onEdit: () => void; onDelete: (series: boolean) => void }) {
  return (
    <div className="event-details" data-testid="event-details">
      <p>
        <span className={`event-type is-${entry.type.toLowerCase()}`}>{t(`event.type.${entry.type}`)}</span>
        {entry.course && <span className="muted"> · {entry.courseName ?? entry.course}</span>}
      </p>
      <p>
        {dateTime(entry.start)}
        {entry.durationMinutes > 0 && ` – ${dateTime(entry.end)}`}
      </p>
      {entry.location && <p>{t('event.at', { location: entry.location })}</p>}
      {entry.description && <p className="event-description">{entry.description}</p>}
      {entry.seriesSize > 1 && <p className="muted">{t('event.inSeries', { n: entry.seriesSize })}</p>}
      {entry.ownerName && entry.type !== 'USER' && <p className="muted">{t('event.addedBy', { name: entry.ownerName })}</p>}
      {entry.canEdit && (
        <div className="actions">
          <button type="button" onClick={onEdit}>
            {t('event.editButton')}
          </button>
          <button type="button" className="quiet danger" onClick={() => onDelete(false)}>
            {t('event.delete')}
          </button>
          {entry.seriesSize > 1 && (
            <button type="button" className="quiet danger" onClick={() => onDelete(true)}>
              {t('event.deleteSeries')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function dialogTitle(entry: CalendarEntry | null, editing: boolean): string {
  if (entry == null) return t('event.new');
  return editing ? t('event.edit') : entry.name;
}
