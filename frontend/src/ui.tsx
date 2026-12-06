import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError } from './api';
import { Toast } from './components/toast';
import { errorText, getLang, t } from './i18n';

/**
 * Loads data with {@code load}; reload() runs it again (after a change). When the deps change (another course, another
 * assignment) the old data is dropped at once, and a failed load drops it too, so pages that show {@code <Loading
 * error>} while there is no data never show stale data or hide an error.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [version, setVersion] = useState(0);
  const run = useCallback(load, deps);
  useEffect(() => {
    setData(null);
  }, [run]);
  useEffect(() => {
    let current = true;
    setError(null);
    run()
      .then((d) => current && setData(d))
      .catch((e) => {
        if (current) {
          setData(null);
          setError(e);
        }
      });
    return () => {
      current = false;
    };
  }, [run, version]);
  return { data, error, reload: () => setVersion((v) => v + 1) };
}

/**
 * An error from the backend, with its code, as the user sees it. The backend's messages are English; in another
 * language the UI's own text for the code is shown when it has one.
 */
export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : undefined;
  const own = getLang() === 'en' ? undefined : errorText(code);
  const message = own ?? (error instanceof Error ? error.message : String(error));
  return (
    <div className="alert error" role="alert">
      {message}
      {code && !code.startsWith('HTTP_') && <span className="code"> ({code})</span>}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <Toast>{children}</Toast>;
}

export function Loading({ error }: { error?: unknown }) {
  return error ? <ErrorBox error={error} /> : <p className="muted">{t('common.loading')}</p>;
}
