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
  isOfflineMode: boolean; // true when user chose "Continue offline" without signing in
  hasEnteredApp: boolean;
  isOnline: boolean;
  simulateOffline: boolean;
  setSimulateOffline: (val: boolean) => void;
  isSyncing: boolean;
  lastSyncResult: SyncExecutionResult | null;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  triggerSync: (options?: { forceFullRestore?: boolean }) => Promise<SyncExecutionResult>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  continueOfflineLocal: () => Promise<void>;
  logout: () => Promise<void>;
  simulateConflictOnServer: () => Promise<void>;
}

const AuthSyncContext = createContext<AuthSyncContextValue | null>(null);

export function AuthSyncProvider({ children }: { children: ReactNode }) {
  // Security: Bearer token lives strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulateOffline, setSimulateOfflineState] = useState(false);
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
        simulateOffline,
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
      if (token && !simulateOffline) {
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
  }, [token, simulateOffline, triggerSync]);

  // Periodic background sync every 30s when authenticated & online
  useEffect(() => {
    if (!token || simulateOffline || !isOnline) return;
    const interval = window.setInterval(() => {
      void triggerSync();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [token, simulateOffline, isOnline, triggerSync]);

  // Auto-push outbox changes shortly after any local write when online & signed in
  useEffect(() => {
    let debounceTimer: number | null = null;
    const unsub = localDb.subscribe(() => {
      const snap = localDb.getSnapshot();
      const hasPending = snap.outbox.some((o) => o.status === 'pending');
      if (hasPending && token && isOnline && !simulateOffline) {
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
  }, [token, isOnline, simulateOffline, triggerSync]);

  const setSimulateOffline = useCallback(
    (val: boolean) => {
      setSimulateOfflineState(val);
      if (!val && token && navigator.onLine) {
        showToast('Back online — flushing queued changes...');
        window.setTimeout(() => {
          void runSyncCycle({ token, simulateOffline: false }).then((res) => {
            setLastSyncResult(res);
            showToast(res.message);
          });
        }, 120);
      } else if (val) {
        showToast('Offline simulation active — writes queue locally.');
      }
    },
    [token, showToast]
  );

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
          device_name: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
        }),
      });
      const data = (await res.json()) as AuthSessionResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to sign in.');
      }
      setToken(data.token);
      setUser(data.user);
      setIsOfflineMode(false);
      // Perform initial restore sync (cursor: null if fresh device)
      const syncRes = await runSyncCycle({
        token: data.token,
        simulateOffline: false,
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
          device_name: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
        }),
      });
      const data = (await res.json()) as AuthSessionResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to create account.');
      }
      setToken(data.token);
      setUser(data.user);
      setIsOfflineMode(false);
      // First launch / reinstall restore path: /sync with cursor: null
      await localDb.clearAllLocal();
      const syncRes = await runSyncCycle({
        token: data.token,
        simulateOffline: false,
        forceFullRestore: true,
      });
      setLastSyncResult(syncRes);
      showToast('Workspace created and restored to local device.');
    },
    [showToast]
  );

  const continueOfflineLocal = useCallback(async () => {
    await localDb.seedOfflineWorkspaceIfEmpty();
    setIsOfflineMode(true);
    showToast('Using local offline database on this device.');
  }, [showToast]);

  const logout = useCallback(async () => {
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken(null);
    setUser(null);
    setIsOfflineMode(false);
    setLastSyncResult(null);
    showToast('Signed out. Local books remain stored on device.');
  }, [token, showToast]);

  const simulateConflictOnServer = useCallback(async () => {
    if (!token) {
      showToast('Sign in first to simulate a remote server conflict.');
      return;
    }
    const localTx = localDb.getSnapshot().data.transactions.find((t) => !t.is_deleted);
    if (!localTx) {
      showToast('Add a transaction first.');
      return;
    }
    // 1. Mutate the same transaction on the server from a pretend secondary device
    const res = await fetch('/api/sync/simulate-conflict', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ transaction_id: localTx.id }),
    });
    if (!res.ok) {
      showToast('Could not create remote conflict.');
      return;
    }
    // 2. Write a conflicting local edit with old base_updated_at (by pausing auto-sync briefly via offline)
    await localDb.writeRecord('transactions', {
      ...localTx,
      note: `${localTx.note.replace(/\s*\(local draft\)$/i, '')} (local draft)`,
      amount: Math.round((localTx.amount + 10) * 100) / 100,
    });
    // 3. Run sync immediately so server rejects the stale edit and surfaces it in Needs Review
    const syncRes = await runSyncCycle({ token, simulateOffline: false });
    setLastSyncResult(syncRes);
    showToast(syncRes.message);
  }, [token, showToast]);

  return (
    <AuthSyncContext.Provider
      value={{
        user,
        token,
        isOfflineMode,
        hasEnteredApp: Boolean(user || isOfflineMode),
        isOnline: isOnline && !simulateOffline,
        simulateOffline,
        setSimulateOffline,
        isSyncing: syncMutation.isPending,
        lastSyncResult,
        toastMessage,
        showToast,
        triggerSync: (opts) => triggerSync(opts),
        login,
        register,
        continueOfflineLocal,
        logout,
        simulateConflictOnServer,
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
