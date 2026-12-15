import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CHOOSER, chooserTarget, typeHelp, typeLabel, type ChooserEntry } from '../activity-view';
import { ActivityIcon, CloseIcon } from '../art';
import { t } from '../i18n';

/**
 * Moodle's "Add an activity or resource" chooser: every type with a line on what it is for, as activities (things
 * students do) and resources (things they read). Picking one opens its settings form for the chosen section.
 */
export function ActivityChooser({
  course,
  section,
  label,
  className = 'button',
}: {
  course: string;
  section: number;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | ChooserEntry['group']>('all');
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const navigate = useNavigate();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  const shown = CHOOSER.filter((e) => tab === 'all' || e.group === tab);
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid={`add-activity-${section}`}>
        {label ?? t('chooser.open')}
      </button>
      <dialog
        ref={dialog}
        className="sheet modal chooser"
        aria-labelledby={title}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === dialog.current && setOpen(false)}
      >
        <div className="sheet-head">
          <h2 id={title}>{t('chooser.title')}</h2>
          <button type="button" className="quiet icon-only" aria-label={t('common.close')} onClick={() => setOpen(false)}>
            <CloseIcon />
          </button>
        </div>
        <div className="chooser-tabs" role="group" aria-label={t('chooser.filter')}>
          {(['all', 'activity', 'resource'] as const).map((g) => (
            <button key={g} type="button" className={tab === g ? 'chip-button is-on' : 'chip-button'} aria-pressed={tab === g} onClick={() => setTab(g)}>
              {t(`chooser.tab.${g}`)}
            </button>
          ))}
        </div>
        {open && (
          <ul className="chooser-grid">
            {shown.map((e) => (
              <li key={e.kind}>
                <button
                  type="button"
                  className={`chooser-tile is-${e.group}`}
                  onClick={() => {
                    setOpen(false);
                    navigate(chooserTarget(course, e.kind, section));
                  }}
                  data-testid={`choose-${e.kind}`}
                >
                  <ActivityIcon type={e.kind} />
                  <b>{t(typeLabel(e.kind))}</b>
                  <span>{t(typeHelp(e.kind))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </dialog>
    </>
  );
}
