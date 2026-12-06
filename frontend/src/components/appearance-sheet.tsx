import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CloseIcon, PaletteIcon } from '../art';
import { t } from '../i18n';
import { AppearanceControls, LanguageControl } from './appearance-controls';

export function AppearanceButton() {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <>
      <button type="button" className="quiet icon-only" aria-label={t('appearance.title')} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <PaletteIcon />
      </button>
      <dialog
        ref={dialog}
        className="sheet"
        aria-labelledby={title}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === dialog.current && setOpen(false)}
      >
        <div className="sheet-head">
          <h2 id={title}>{t('appearance.title')}</h2>
          <button type="button" className="quiet icon-only" aria-label={t('common.close')} onClick={() => setOpen(false)}>
            <CloseIcon />
          </button>
        </div>
        {open && (
          <>
            <AppearanceControls />
            <LanguageControl />
            <p className="appearance-more">
              <Link to="/appearance">{t('appearance.open')}</Link>
            </p>
          </>
        )}
      </dialog>
    </>
  );
}
