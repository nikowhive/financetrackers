import { useMemo, useState, type FormEvent } from 'react';
import { CalendarCheck2, Lock, LockOpen, X } from 'lucide-react';
import { useAuthSync } from '../context/AuthSyncContext.tsx';
import { generateId, localDb } from '../db/localDb.ts';
import { useLocalDb } from '../hooks/useLocalDb.ts';
import {
  computeEntityTotalBalance,
  computeMonthCashflow,
  formatMoney,
  formatMonthLabel,
  getAvailableMonths,
  getEndDateOfMonth,
  previousMonthKey,
} from '../lib/format.ts';
import type { MonthCloseRecord } from '../shared/types.ts';

export function MonthCloseScreen() {
  const db = useLocalDb();
  const { showToast } = useAuthSync();

  const entities = useMemo(
    () =>
      db.data.entities.filter(
        (e) =>
          !e.is_deleted &&
          (db.activeEntityId === 'all' || e.id === db.activeEntityId)
      ),
    [db.data.entities, db.activeEntityId]
  );

  const months = useMemo(() => getAvailableMonths(db.data), [db.data]);
  const [selectedPeriod, setSelectedPeriod] = useState(previousMonthKey());

  const [closingEntityId, setClosingEntityId] = useState<string | null>(null);
  const [confirmedBalance, setConfirmedBalance] = useState('');
  const [closeNote, setCloseNote] = useState('');

  const [reopeningClose, setReopeningClose] = useState<MonthCloseRecord | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const openCloseModal = (entityId: string, computed: number) => {
    setClosingEntityId(entityId);
    setConfirmedBalance(String(computed));
    setCloseNote('');
  };

  const handleConfirmClose = async (e: FormEvent) => {
    e.preventDefault();
    if (!closingEntityId) return;
    const endDate = getEndDateOfMonth(selectedPeriod);
    const computed = computeEntityTotalBalance(closingEntityId, db.data, endDate);
    const confirmed = Number(confirmedBalance);
    if (!Number.isFinite(confirmed)) return;

    const existing = db.data.month_closes.find(
      (mc) =>
        !mc.is_deleted &&
        mc.entity_id === closingEntityId &&
        mc.period_month === selectedPeriod
    );

    await localDb.writeRecord('month_closes', {
      id: existing?.id ?? generateId(),
      entity_id: closingEntityId,
      period_month: selectedPeriod,
      computed_closing_balance: computed,
      confirmed_closing_balance: Math.round(confirmed * 100) / 100,
      adjustment_amount: Math.round((confirmed - computed) * 100) / 100,
      status: 'closed',
      closed_at: new Date().toISOString(),
      note: closeNote.trim() || 'Confirmed closing balance.',
      reopen_reason: existing?.reopen_reason ?? null,
      reopened_at: existing?.reopened_at ?? null,
    });

    setClosingEntityId(null);
    showToast(`${formatMonthLabel(selectedPeriod)} locked for edits.`);
  };

  const handleConfirmReopen = async (e: FormEvent) => {
    e.preventDefault();
    if (!reopeningClose || !reopenReason.trim()) return;
    await localDb.writeRecord('month_closes', {
      ...reopeningClose,
      status: 'reopened',
      reopen_reason: reopenReason.trim(),
      reopened_at: new Date().toISOString(),
    });
    setReopeningClose(null);
    setReopenReason('');
    showToast(`Reopened ${formatMonthLabel(reopeningClose.period_month)}.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Month-End Close</h2>
          <p className="text-xs text-ink-muted">
            Locking a period prevents backdated edits on both device and server until explicitly reopened with a reason.
          </p>
        </div>

        <select
          value={selectedPeriod}
          onChange={(e) => setSelectedPeriod(e.target.value)}
          aria-label="Choose period month"
          className="min-h-[40px] rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink"
        >
          {months.map((m) => (
            <option key={m} value={m}>
              {formatMonthLabel(m)}
            </option>
          ))}
        </select>
      </div>

      {/* Per-entity reconciliation cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {entities.map((entity) => {
          const endDate = getEndDateOfMonth(selectedPeriod);
          const computedClosing = computeEntityTotalBalance(entity.id, db.data, endDate);
          const flow = computeMonthCashflow(db.data, entity.id, selectedPeriod);
          const closeRecord = db.data.month_closes.find(
            (mc) =>
              !mc.is_deleted &&
              mc.entity_id === entity.id &&
              mc.period_month === selectedPeriod
          );
          const isClosed = closeRecord?.status === 'closed';

          return (
            <div
              key={entity.id}
              className="flex flex-col justify-between rounded-xl border border-line bg-surface p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-ink">{entity.name}</div>
                    <div className="text-xs text-ink-muted">{formatMonthLabel(selectedPeriod)}</div>
                  </div>
                  <span
                    className={`flex items-center gap-1 text-xs font-semibold ${
                      isClosed ? 'text-accent' : 'text-warn'
                    }`}
                  >
                    {isClosed ? <Lock className="h-3.5 w-3.5" /> : <CalendarCheck2 className="h-3.5 w-3.5" />}
                    {isClosed ? 'Closed' : 'Open'}
                  </span>
                </div>

                <div className="mt-4 space-y-2 border-t border-line pt-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Income</span>
                    <span className="font-mono tabular-nums text-inflow">
                      {formatMoney(flow.income, entity.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Expenses</span>
                    <span className="font-mono tabular-nums text-ink">
                      {formatMoney(flow.expense, entity.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-line pt-2 font-medium">
                    <span className="text-ink">Computed Closing</span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                      {formatMoney(computedClosing, entity.currency)}
                    </span>
                  </div>
                  {closeRecord && (
                    <div className="flex justify-between text-ink-secondary">
                      <span>Confirmed</span>
                      <span className="font-mono tabular-nums">
                        {formatMoney(closeRecord.confirmed_closing_balance, entity.currency)}
                      </span>
                    </div>
                  )}
                  {closeRecord?.reopen_reason && (
                    <div className="rounded-lg bg-warn-soft p-2 text-[11px] text-warn">
                      Last reopened: {closeRecord.reopen_reason}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5">
                {isClosed && closeRecord ? (
                  <button
                    type="button"
                    onClick={() => {
                      setReopeningClose(closeRecord);
                      setReopenReason('');
                    }}
                    className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-canvas text-xs font-semibold text-ink hover:border-line-strong"
                  >
                    <LockOpen className="h-3.5 w-3.5" />
                    Reopen With Reason
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openCloseModal(entity.id, computedClosing)}
                    className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-accent text-xs font-semibold text-white hover:bg-accent-hover"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Confirm & Lock Month
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Historical Audit Log */}
      <div className="rounded-xl border border-line bg-surface p-5">
        <h3 className="mb-3 text-sm font-semibold text-ink">Close History</h3>
        {db.data.month_closes.filter((m) => !m.is_deleted).length === 0 ? (
          <p className="text-xs text-ink-muted">No closed periods recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  <th className="pb-2 pr-4">Period</th>
                  <th className="pb-2 px-3">Entity</th>
                  <th className="pb-2 px-3">Status</th>
                  <th className="pb-2 px-3 text-right">Confirmed</th>
                  <th className="pb-2 px-3 text-right">Adjustment</th>
                  <th className="pb-2 pl-3">Note / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {db.data.month_closes
                  .filter((mc) => !mc.is_deleted)
                  .sort((a, b) => b.period_month.localeCompare(a.period_month))
                  .map((mc) => {
                    const ent = db.data.entities.find((e) => e.id === mc.entity_id);
                    return (
                      <tr key={mc.id}>
                        <td className="py-2.5 pr-4 font-mono font-medium text-ink">
                          {mc.period_month}
                        </td>
                        <td className="px-3 py-2.5 text-ink">{ent?.name ?? 'Entity'}</td>
                        <td className="px-3 py-2.5 font-medium">
                          {mc.status === 'closed' ? (
                            <span className="text-accent">Closed</span>
                          ) : (
                            <span className="text-warn">Reopened</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                          {formatMoney(mc.confirmed_closing_balance, ent?.currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                          {formatMoney(mc.adjustment_amount, ent?.currency, true)}
                        </td>
                        <td className="pl-3 py-2.5 text-ink-secondary">
                          {mc.status === 'reopened' && mc.reopen_reason
                            ? `Reopened: ${mc.reopen_reason}`
                            : mc.note}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirm & Lock Modal */}
      {closingEntityId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleConfirmClose}
            className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl animate-sheet-up"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">
                Close {formatMonthLabel(selectedPeriod)}
              </h3>
              <button
                type="button"
                onClick={() => setClosingEntityId(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Confirmed Closing Balance (adjust if bank statement differs)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={confirmedBalance}
                  onChange={(e) => setConfirmedBalance(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-canvas px-3 font-mono text-lg font-semibold tabular-nums text-ink focus:border-accent"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Reconciliation note
                </label>
                <input
                  type="text"
                  value={closeNote}
                  onChange={(e) => setCloseNote(e.target.value)}
                  placeholder="e.g. Matched ending bank statement"
                  className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setClosingEntityId(null)}
                className="min-h-[40px] rounded-lg border border-line px-4 text-xs font-medium text-ink hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Lock Period
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reopen With Reason Modal */}
      {reopeningClose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleConfirmReopen}
            className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl animate-sheet-up"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">
                Reopen {formatMonthLabel(reopeningClose.period_month)}
              </h3>
              <button
                type="button"
                onClick={() => setReopeningClose(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-3 text-xs text-ink-secondary">
              Reopening unlocks this period for edits and logs your reason in the audit history synced across devices.
            </p>
            <textarea
              required
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Explain why this closed period needs adjustment..."
              className="w-full rounded-lg border border-line bg-canvas p-3 text-sm text-ink focus:border-accent"
            />

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReopeningClose(null)}
                className="min-h-[40px] rounded-lg border border-line px-4 text-xs font-medium text-ink hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-ink px-4 text-xs font-semibold text-white hover:bg-ink/90"
              >
                Reopen Period
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
