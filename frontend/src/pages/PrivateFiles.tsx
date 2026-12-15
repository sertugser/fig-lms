import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, type PrivateFile, type PrivateFolder, type PrivateListing } from '../api';
import { ActivityIcon } from '../art';
import { bytes, dateTime } from '../format';
import { t } from '../i18n';
import { LoadFailed } from '../load-failed';
import { clashes, quotaPercent, uploadProblem } from '../private-files-view';
import { ErrorBox, Notice } from '../ui';

/**
 * The user's private files (REQ-FIL-08, Moodle's "Private files"): folders, upload by picking or dropping files,
 * rename, move, delete and download, with the quota. Only the owner sees them.
 */
export default function PrivateFiles() {
  const [params, setParams] = useSearchParams();
  const folder = params.get('folder');
  const [listing, setListing] = useState<PrivateListing | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLoadError(null);
    api
      .get<PrivateListing>(`/api/files/private${folder ? `?folder=${encodeURIComponent(folder)}` : ''}`)
      .then(setListing, setLoadError);
  }, [folder]);

  if (!listing) return loadError ? <LoadFailed title={t('privateFiles.loadFailed')} error={loadError} /> : <p className="muted">{t('common.loading')}</p>;
  const current = listing;

  const open = (id: number | null) => setParams(id == null || id === current.path[0]?.id ? {} : { folder: String(id) });

  async function act(action: () => Promise<PrivateListing>, done?: string) {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      setListing(await action());
      if (done) setNotice(done);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  function upload(files: File[]) {
    if (files.length === 0) return;
    const problem = uploadProblem(files, current);
    if (problem) {
      setError(new Error(problem.kind === 'quota' ? t('privateFiles.quotaFull') : t('privateFiles.tooLarge', { name: problem.name })));
      return;
    }
    const same = clashes(files, current);
    if (same.length > 0 && !window.confirm(t('privateFiles.confirmReplace', { names: same.join(', ') }))) return;
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    act(
      () => api.post<PrivateListing>(`/api/files/private/files?folder=${current.folderId}&overwrite=${same.length > 0}`, form),
      t('privateFiles.uploaded', { n: files.length }),
    );
  }

  function drop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    upload(Array.from(e.dataTransfer.files));
  }

  const percent = quotaPercent(current.usedBytes, current.quotaBytes);
  const empty = current.folders.length === 0 && current.files.length === 0;
  return (
    <div className="private-files">
      <header className="page-head">
        <div>
          <h1>{t('privateFiles.title')}</h1>
          <p className="muted">{t('privateFiles.lead')}</p>
        </div>
        <div className="quota" aria-label={t('privateFiles.quota')}>
          <span className="quota-bar" aria-hidden="true">
            <span style={{ width: `${percent}%` }} className={percent >= 90 ? 'is-full' : undefined} />
          </span>
          <span className="muted small-print" data-testid="quota">
            {t('privateFiles.used', { used: bytes(current.usedBytes), quota: bytes(current.quotaBytes) })}
          </span>
        </div>
      </header>
      {notice && <Notice>{notice}</Notice>}
      <ErrorBox error={error} />

      <nav className="crumbs folder-path" aria-label={t('privateFiles.path')}>
        {current.path.map((p, i) => (
          <span key={p.id}>
            {i > 0 && ' / '}
            {i === current.path.length - 1 ? (
              <b aria-current="page">{p.name || t('privateFiles.top')}</b>
            ) : (
              <button type="button" className="link" onClick={() => open(p.id)}>
                {p.name || t('privateFiles.top')}
              </button>
            )}
          </span>
        ))}
      </nav>

      <div
        className={dragging ? 'drop-zone is-over' : 'drop-zone'}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        <p>{t('privateFiles.drop')}</p>
        <div className="actions">
          <button type="button" onClick={() => input.current?.click()} disabled={busy}>
            {t('privateFiles.upload')}
          </button>
          <NewFolder disabled={busy} onCreate={(name) => act(() => api.post<PrivateListing>('/api/files/private/folders', { parentId: current.folderId, name }), t('privateFiles.folderCreated', { name }))} />
        </div>
        <input
          ref={input}
          type="file"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="private-upload"
          onChange={(e) => {
            upload(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        <p className="muted small-print">{t('privateFiles.limit', { max: bytes(current.maxUploadBytes) })}</p>
      </div>

      {empty ? (
        <p className="muted">{t('privateFiles.empty')}</p>
      ) : (
        <div className="scroll" role="region" aria-labelledby="private-list" tabIndex={0}>
          <h2 id="private-list" className="sr-only">
            {t('privateFiles.listTitle')}
          </h2>
          <table className="admin-table file-table" data-testid="private-files">
            <thead>
              <tr>
                <th scope="col">{t('privateFiles.name')}</th>
                <th scope="col">{t('privateFiles.size')}</th>
                <th scope="col">{t('privateFiles.added')}</th>
                <th scope="col" aria-label={t('privateFiles.actions')} />
              </tr>
            </thead>
            <tbody>
              {current.folders.map((f) => (
                <FolderRow
                  key={`d${f.id}`}
                  folder={f}
                  onOpen={() => open(f.id)}
                  onRename={(name) => act(() => api.put<PrivateListing>(`/api/files/private/folders/${f.id}`, { name }))}
                  onDelete={() => {
                    if (window.confirm(t('privateFiles.confirmDeleteFolder', { name: f.name }))) {
                      act(() => api.delete<PrivateListing>(`/api/files/private/folders/${f.id}`), t('privateFiles.deleted', { name: f.name }));
                    }
                  }}
                />
              ))}
              {current.files.map((f) => (
                <FileRow
                  key={`f${f.id}`}
                  file={f}
                  targets={[...(current.path.length > 1 ? [current.path[current.path.length - 2]] : []), ...current.folders.map((x) => ({ id: x.id, name: x.name }))]}
                  onChange={(change) => act(() => api.put<PrivateListing>(`/api/files/private/files/${f.id}`, change))}
                  onDelete={() => {
                    if (window.confirm(t('privateFiles.confirmDelete', { name: f.filename }))) {
                      act(() => api.delete<PrivateListing>(`/api/files/private/files/${f.id}`), t('privateFiles.deleted', { name: f.filename }));
                    }
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function NewFolder({ disabled, onCreate }: { disabled: boolean; onCreate: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  if (!open)
    return (
      <button type="button" className="secondary" onClick={() => setOpen(true)} disabled={disabled}>
        {t('privateFiles.newFolder')}
      </button>
    );
  function submit(e: FormEvent) {
    e.preventDefault();
    onCreate(name);
    setName('');
    setOpen(false);
  }
  return (
    <form className="inline-form" onSubmit={submit}>
      <label>
        {t('privateFiles.folderName')}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} required autoFocus />
      </label>
      <button type="submit" className="small">
        {t('privateFiles.create')}
      </button>
      <button type="button" className="quiet small" onClick={() => setOpen(false)}>
        {t('common.cancel')}
      </button>
    </form>
  );
}

function FolderRow({ folder: f, onOpen, onRename, onDelete }: { folder: PrivateFolder; onOpen: () => void; onRename: (name: string) => void; onDelete: () => void }) {
  return (
    <tr data-testid={`folder-${f.name}`}>
      <th scope="row">
        <button type="button" className="link file-name" onClick={onOpen}>
          <FolderIcon /> {f.name}
        </button>
      </th>
      <td className="muted">{t('privateFiles.folderCounts', { files: f.files, folders: f.folders })}</td>
      <td className="muted">{dateTime(f.timeCreated)}</td>
      <td className="row-actions">
        <button
          type="button"
          className="quiet small"
          onClick={() => {
            const name = window.prompt(t('privateFiles.renamePrompt'), f.name);
            if (name && name !== f.name) onRename(name);
          }}
        >
          {t('privateFiles.rename')}
        </button>
        <button type="button" className="quiet small danger" onClick={onDelete}>
          {t('privateFiles.delete')}
        </button>
      </td>
    </tr>
  );
}

function FileRow({
  file: f,
  targets,
  onChange,
  onDelete,
}: {
  file: PrivateFile;
  targets: { id: number; name: string }[];
  onChange: (change: { filename?: string; folderId?: number }) => void;
  onDelete: () => void;
}) {
  return (
    <tr data-testid={`file-${f.filename}`}>
      <th scope="row">
        <a href={f.url} download className="file-name">
          <ActivityIcon type="RESOURCE" /> {f.filename}
        </a>
      </th>
      <td>{bytes(f.size)}</td>
      <td className="muted">{dateTime(f.timeCreated)}</td>
      <td className="row-actions">
        <button
          type="button"
          className="quiet small"
          onClick={() => {
            const name = window.prompt(t('privateFiles.renamePrompt'), f.filename);
            if (name && name !== f.filename) onChange({ filename: name });
          }}
        >
          {t('privateFiles.rename')}
        </button>
        {targets.length > 0 && (
          <select
            className="small"
            value=""
            aria-label={t('privateFiles.moveTo', { name: f.filename })}
            onChange={(e) => e.target.value && onChange({ folderId: Number(e.target.value) })}
          >
            <option value="">{t('privateFiles.move')}</option>
            {targets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.name || t('privateFiles.top')}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="quiet small danger" onClick={onDelete}>
          {t('privateFiles.delete')}
        </button>
      </td>
    </tr>
  );
}

export function FolderIcon() {
  return (
    <svg className="icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 6h6l2 2h10v11H3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}
