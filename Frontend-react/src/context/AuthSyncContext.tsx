import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useMutation } from '@tanstack/react-query';
import { localDb } from '../db/localDb.ts';
import { runSyncCycle, type SyncExecutionResult } from '../sync/syncEngine.ts';
import type { AuthSessionResponse, AuthUser } from '../shared/types.ts';

interface AuthSyncContextValue {
  user: AuthUser | null;
  token: string | null;
  hasEnteredApp: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncResult: SyncExecutionResult | null;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  triggerSync: (options?: { forceFullRestore?: boolean }) => Promise<SyncExecutionResult>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthSyncContext = createContext<AuthSyncContextValue | null>(null);

export function AuthSyncProvider({ children }: { children: ReactNode }) {
  // Security: Bearer token lives strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncResult, setLastSyncResult] = useState<SyncExecutionResult | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  // TanStack Query solely for the network sync concern
  const syncMutation = useMutation({
    mutationFn: async (opts?: { forceFullRestore?: boolean; tokenOverride?: string | null }) => {
      return await runSyncCycle({
        token: opts?.tokenOverride !== undefined ? opts.tokenOverride : token,
        forceFullRestore: opts?.forceFullRestore,
      });
    },
    onSuccess: (result) => {
      setLastSyncResult(result);
    },
  });

  const triggerSync = useCallback(
    async (options?: { forceFullRestore?: boolean; tokenOverride?: string | null }) => {
      return await syncMutation.mutateAsync(options);
    },
    [syncMutation]
  );

  // Listen to browser connectivity events and auto-flush outbox on reconnect
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (token) {
        void triggerSync();
      }
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [token, triggerSync]);

  // Periodic background sync every 30s when authenticated & online
  useEffect(() => {
    if (!token || !isOnline) return;
    const interval = window.setInterval(() => {
      void triggerSync();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [token, isOnline, triggerSync]);

  // Auto-push outbox changes shortly after any local write when online & signed in
  useEffect(() => {
    let debounceTimer: number | null = null;
    const unsub = localDb.subscribe(() => {
      const snap = localDb.getSnapshot();
      const hasPending = snap.outbox.some((o) => o.status === 'pending');
      if (hasPending && token && isOnline) {
        if (debounceTimer) window.clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(() => {
          void triggerSync();
        }, 650);
      }
    });
    return () => {
      unsub();
      if (debounceTimer) window.clearTimeout(debounceTimer);
    };
  }, [token, isOnline, triggerSync]);

  const login = useCallback(
    async (email: string, password: string) => {
      await localDb.init();
      const deviceId = localDb.getSnapshot().deviceId;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          device_id: deviceId,
        }),
      });
      const data = (await res.json()) as AuthSessionResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to sign in.');
      }
      setToken(data.token);
      setUser(data.user);
      // Perform initial restore sync (cursor: null if fresh device)
      const syncRes = await runSyncCycle({
        token: data.token,
        forceFullRestore: localDb.getSnapshot().cursor === null,
      });
      setLastSyncResult(syncRes);
      showToast(`Signed in · ${syncRes.message}`);
    },
    [showToast]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      await localDb.init();
      const deviceId = localDb.getSnapshot().deviceId;
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          password,
          device_id: deviceId,
        }),
      });
      const data = (await res.json()) as AuthSessionResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to create account.');
      }
      setToken(data.token);
      setUser(data.user);
      // First launch / reinstall restore path: /sync with cursor: null
      await localDb.clearAllLocal();
      const syncRes = await runSyncCycle({
        token: data.token,
        forceFullRestore: true,
      });
      setLastSyncResult(syncRes);
      showToast('Workspace created and restored to local device.');
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken(null);
    setUser(null);
    setLastSyncResult(null);
    showToast('Signed out.');
  }, [token, showToast]);

  return (
    <AuthSyncContext.Provider
      value={{
        user,
        token,
        hasEnteredApp: Boolean(user),
        isOnline,
        isSyncing: syncMutation.isPending,
        lastSyncResult,
        toastMessage,
        showToast,
        triggerSync: (opts) => triggerSync(opts),
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthSyncContext.Provider>
  );
}

export function useAuthSync(): AuthSyncContextValue {
  const ctx = useContext(AuthSyncContext);
  if (!ctx) throw new Error('useAuthSync must be used inside AuthSyncProvider');
  return ctx;
}
