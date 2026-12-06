import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, CloseIcon } from '../art';
import { t } from '../i18n';

const SHOWN_FOR = 6000;

export const TOAST_REGION = 'toasts';

export function Toast({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!open || held) return;
    const timer = window.setTimeout(() => setOpen(false), SHOWN_FOR);
    return () => window.clearTimeout(timer);
  }, [open, held]);
  if (!open) return null;
  return createPortal(
    <div
      className="toast"
      role="status"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className="toast-mark">
        <CheckIcon />
      </span>
      <span className="toast-text">{children}</span>
      <button type="button" className="quiet icon-only" aria-label={t('common.dismiss')} onClick={() => setOpen(false)}>
        <CloseIcon />
      </button>
    </div>,
    document.getElementById(TOAST_REGION) ?? document.body,
  );
}
