import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, whenUnauthenticated, type Me } from './api';

interface Session {
  me: Me | null;
  loading: boolean;
  /** Why /api/identity/me could not be asked on start (backend down), if it could not. */
  startError: unknown;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

/** Who is logged in. The backend keeps the session (cookie); the UI asks /api/identity/me once on start. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [startError, setStartError] = useState<unknown>(null);

  const loadMe = useCallback(async () => {
    try {
      setMe(await api.get<Me>('/api/identity/me'));
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) throw e;
      setMe(null);
    }
  }, []);

  useEffect(() => {
    loadMe()
      .then(() => setStartError(null))
      .catch((e) => setStartError(e))
      .finally(() => setLoading(false));
  }, [loadMe]);

  // A 401 from any call means the session is gone: forget the user, so the UI goes back to the login page.
  useEffect(() => {
    whenUnauthenticated(() => setMe(null));
    return () => whenUnauthenticated(null);
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      await api.post('/api/identity/login', { username, password });
      await loadMe();
      setStartError(null);
    },
    [loadMe],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/api/identity/logout');
    } finally {
      setMe(null);
    }
  }, []);

  return <SessionContext.Provider value={{ me, loading, startError, login, logout }}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession outside SessionProvider');
  return session;
}
