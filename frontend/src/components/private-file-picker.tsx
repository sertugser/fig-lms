import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type PrivateListing } from '../api';
import { toggled } from '../admin-view';
import { CloseIcon } from '../art';
import { bytes } from '../format';
import { t } from '../i18n';
import { FolderIcon } from '../pages/PrivateFiles';
import { ErrorBox } from '../ui';

/**
 * Moodle's file picker with the "Private files" repository (REQ-FIL-08): browse your own folders, tick files and
 * copy them into a course file resource.
 */
export function PrivateFilePicker({ activityId, onAdded }: { activityId: number; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState<number | null>(null);
  const [listing, setListing] = useState<PrivateListing | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [error, setError] = useState<unknown>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    api.get<PrivateListing>(`/api/files/private${folder ? `?folder=${folder}` : ''}`).then(setListing, setError);
  }, [open, folder]);

  async function add() {
    setError(null);
    try {
      await api.post(`/api/activity/activities/${activityId}/files/private`, { fileIds: chosen });
      setChosen([]);
      setOpen(false);
      onAdded();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <>
      <button type="button" className="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid="pick-private">
        {t('picker.open')}
      </button>
      <dialog ref={dialog} className="sheet modal picker" aria-labelledby={title} onClose={() => setOpen(false)} onClick={(e) => e.target === dialog.current && setOpen(false)}>
        <div className="sheet-head">
          <h2 id={title}>{t('picker.title')}</h2>
          <button type="button" className="quiet icon-only" aria-label={t('common.close')} onClick={() => setOpen(false)}>
            <CloseIcon />
          </button>
        </div>
        <ErrorBox error={error} />
        {open && listing && (
          <>
            <p className="crumbs">
              {listing.path.map((p, i) => (
                <span key={p.id}>
                  {i > 0 && ' / '}
                  <button type="button" className="link" onClick={() => setFolder(i === 0 ? null : p.id)}>
                    {p.name || t('privateFiles.top')}
                  </button>
                </span>
              ))}
            </p>
            {listing.folders.length === 0 && listing.files.length === 0 && (
              <p className="muted">
                {t('picker.empty')} <Link to="/files">{t('picker.goToFiles')}</Link>
              </p>
            )}
            <ul className="picker-list">
              {listing.folders.map((f) => (
                <li key={`d${f.id}`}>
                  <button type="button" className="link" onClick={() => setFolder(f.id)}>
                    <FolderIcon /> {f.name}
                  </button>
                </li>
              ))}
              {listing.files.map((f) => (
                <li key={f.id}>
                  <label className="inline">
                    <input type="checkbox" checked={chosen.includes(f.id)} onChange={() => setChosen((c) => toggled(c, f.id))} /> {f.filename}{' '}
                    <span className="muted">{bytes(f.size)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="actions">
          <button type="button" onClick={add} disabled={chosen.length === 0} data-testid="add-private">
            {t('picker.add', { n: chosen.length })}
          </button>
          <button type="button" className="secondary" onClick={() => setOpen(false)}>
            {t('common.cancel')}
          </button>
        </div>
      </dialog>
    </>
  );
}
