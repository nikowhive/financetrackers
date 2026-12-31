import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useAuthSync } from '../context/AuthSyncContext.tsx';
import { localDb } from '../db/localDb.ts';
import { useLocalDb } from '../hooks/useLocalDb.ts';
import type { AppScreen } from '../shared/types.ts';

interface SyncReviewDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (screen: AppScreen) => void;
}

export function SyncReviewDrawer({ open, onClose, onNavigate }: SyncReviewDrawerProps) {
  const db = useLocalDb();
  const {
    user,
    token,
    isOnline,
    simulateOffline,
    setSimulateOffline,
    isSyncing,
    triggerSync,
    simulateConflictOnServer,
    showToast,
  } = useAuthSync();

  if (!open) return null;

  const pendingOps = db.outbox.filter((o) => o.status === 'pending' || o.status === 'syncing');
  const rejectedOps = db.outbox.filter((o) => o.status === 'rejected');

  const handleRetry = async (opId: string) => {
    await localDb.retryRejectedOp(opId);
    if (token && isOnline) {
      const res = await triggerSync();
      showToast(res.message);
    } else {
      showToast('Moved back to pending queue.');
    }
  };

  const handleDiscard = async (opId: string) => {
    await localDb.discardRejectedOp(opId);
    if (token && isOnline) {
      await triggerSync({ forceFullRestore: true });
    }
    showToast('Rejected edit discarded; local view refreshed.');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px] animate-fade-in">
      <div className="flex h-full w-full max-w-md flex-col bg-surface shadow-2xl animate-sheet-up">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Sync & Outbox Review</h2>
            <p className="text-xs text-ink-muted">
              Device <span className="font-mono">{db.deviceId}</span>
              {' · '}
              Cursor <span className="font-mono tabular-nums">{db.cursor ?? 'null'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
            aria-label="Close sync drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Status summary */}
          <div className="rounded-xl border border-line bg-canvas p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {isOnline ? (
                  <Cloud className="h-5 w-5 text-accent" />
                ) : (
                  <CloudOff className="h-5 w-5 text-warn" />
                )}
                <div>
                  <div className="text-sm font-semibold text-ink">
                    {!token
                      ? 'Local Device Only'
                      : !isOnline
                        ? 'Offline (Queueing Locally)'
                        : isSyncing
                          ? 'Syncing with Server...'
                          : 'Connected & Ready'}
                  </div>
                  <div className="text-xs text-ink-muted">
                    {user ? user.email : 'Sign in from Settings to enable cloud sync'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={isSyncing || !token || !isOnline}
                onClick={async () => {
                  const res = await triggerSync();
                  showToast(res.message);
                }}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-secondary">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={simulateOffline}
                  onChange={(e) => setSimulateOffline(e.target.checked)}
                  className="h-4 w-4 rounded border-line-strong accent-accent"
                />
                <span>Simulate offline mode</span>
              </label>
              <span className="font-mono tabular-nums text-ink-muted">
                {db.lastSyncedAt
                  ? `Last: ${new Date(db.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                  : 'Never synced'}
              </span>
            </div>
          </div>

          {/* Rejected ops needing review */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                Needs Review ({rejectedOps.length})
              </h3>
              {token && (
                <button
                  type="button"
                  onClick={() => void simulateConflictOnServer()}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Test Conflict
                </button>
              )}
            </div>

            {rejectedOps.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-line px-3.5 py-3 text-xs text-ink-muted">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-inflow" />
                <span>No rejected operations. All server responses were clean.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {rejectedOps.map((op) => (
                  <div
                    key={op.op_id}
                    className="rounded-xl border border-outflow/30 bg-outflow-soft p-3.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-outflow" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-outflow">
                            {op.error_code === 'MONTH_CLOSED'
                              ? 'Locked Period'
                              : op.error_code === 'VERSION_CONFLICT'
                                ? 'Version Conflict'
                                : 'Rejected'}
                          </span>
                          <span className="font-mono text-[11px] text-ink-muted">
                            {op.table_name}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-ink">{op.error_reason}</p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleRetry(op.op_id)}
                            className="flex min-h-[34px] items-center gap-1 rounded-md border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-subtle"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Force Retry
                          </button>
                          {op.error_code === 'MONTH_CLOSED' && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onNavigate('month-close');
                              }}
                              className="flex min-h-[34px] items-center rounded-md border border-line-strong bg-surface px-2.5 text-xs font-medium text-accent hover:bg-accent-soft"
                            >
                              Open Month Close
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDiscard(op.op_id)}
                            className="flex min-h-[34px] items-center gap-1 rounded-md px-2 text-xs font-medium text-outflow hover:bg-white/70"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Accept Server
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Outbox Queue */}
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">
              Pending Outbox ({pendingOps.length})
            </h3>
            {pendingOps.length === 0 ? (
              <div className="rounded-lg border border-line px-3.5 py-3 text-xs text-ink-muted">
                Queue is empty. Every local write is synced.
              </div>
            ) : (
              <div className="divide-y divide-line rounded-xl border border-line">
                {pendingOps.map((op) => (
                  <div key={op.op_id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-ink">
                        {op.table_name} · {op.operation}
                      </div>
                      <div className="truncate font-mono text-[11px] text-ink-muted">
                        {op.record_id.slice(0, 12)} · {new Date(op.created_at).toLocaleTimeString()}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-warn">
                      {op.status === 'syncing' ? 'Sending' : 'Queued'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-line bg-canvas px-5 py-3.5 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isSyncing || !token || !isOnline}
            onClick={async () => {
              const res = await triggerSync({ forceFullRestore: true });
              showToast(res.message);
            }}
            className="text-xs font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
          >
            Full Restore (cursor: null)
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg border border-line bg-surface px-4 text-xs font-medium text-ink hover:bg-surface-subtle"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export function SyncIndicatorButton({ onClick }: { onClick: () => void }) {
  const db = useLocalDb();
  const { isOnline, isSyncing, token } = useAuthSync();

  const pendingCount = db.outbox.filter((o) => o.status === 'pending' || o.status === 'syncing').length;
  const rejectedCount = db.outbox.filter((o) => o.status === 'rejected').length;

  let label = 'Synced';
  let toneClass = 'text-ink-secondary hover:bg-surface-subtle';
  let icon = <CheckCircle2 className="h-4 w-4 text-accent" />;

  if (rejectedCount > 0) {
    label = `${rejectedCount} Review`;
    toneClass = 'text-outflow bg-outflow-soft hover:bg-outflow-soft';
    icon = <AlertTriangle className="h-4 w-4 text-outflow" />;
  } else if (isSyncing) {
    label = 'Syncing';
    toneClass = 'text-accent bg-accent-soft';
    icon = <RefreshCw className="h-4 w-4 animate-spin text-accent" />;
  } else if (!isOnline) {
    label = pendingCount > 0 ? `Offline · ${pendingCount}` : 'Offline';
    toneClass = 'text-warn bg-warn-soft';
    icon = <CloudOff className="h-4 w-4 text-warn" />;
  } else if (pendingCount > 0) {
    label = `${pendingCount} Queued`;
    toneClass = 'text-warn bg-warn-soft';
    icon = <Cloud className="h-4 w-4 text-warn" />;
  } else if (!token) {
    label = 'Local Only';
    toneClass = 'text-ink-secondary hover:bg-surface-subtle';
    icon = <CloudOff className="h-4 w-4 text-ink-muted" />;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${toneClass}`}
      aria-label="Open sync and conflict review panel"
    >
      {icon}
      <span className="tabular-nums">{label}</span>
    </button>
  );
}
