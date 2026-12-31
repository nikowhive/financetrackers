import { useMemo, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, Plus, Users, X } from 'lucide-react';
import { useAuthSync } from '../context/AuthSyncContext.tsx';
import { localDb } from '../db/localDb.ts';
import { useLocalDb } from '../hooks/useLocalDb.ts';
import {
  currentMonthKey,
  formatMoney,
  formatShortDate,
  todayIsoDate,
} from '../lib/format.ts';
import type { EmployeeRecord } from '../shared/types.ts';

export function PayrollScreen() {
  const db = useLocalDb();
  const { showToast } = useAuthSync();

  const entities = useMemo(
    () => db.data.entities.filter((e) => !e.is_deleted && e.type === 'business'),
    [db.data.entities]
  );

  const [selectedEntityId, setSelectedEntityId] = useState<string>(() => {
    if (db.activeEntityId !== 'all') return db.activeEntityId;
    return entities[0]?.id ?? '';
  });

  const activeEntityId =
    db.activeEntityId !== 'all'
      ? db.activeEntityId
      : selectedEntityId || entities[0]?.id || '';

  const activeEntity = db.data.entities.find((e) => e.id === activeEntityId);

  const employees = useMemo(
    () =>
      db.data.employees.filter(
        (e) => !e.is_deleted && e.entity_id === activeEntityId
      ),
    [db.data.employees, activeEntityId]
  );

  const accounts = useMemo(
    () =>
      db.data.accounts.filter(
        (a) => !a.is_deleted && a.entity_id === activeEntityId
      ),
    [db.data.accounts, activeEntityId]
  );

  const [expandedEmpId, setExpandedEmpId] = useState<string | null>(null);
  const [payingEmp, setPayingEmp] = useState<EmployeeRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(todayIsoDate());
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  const currMonth = currentMonthKey();

  const paymentsByEmp = useMemo(() => {
    const map = new Map<string, typeof db.data.payroll_payments>();
    for (const p of db.data.payroll_payments) {
      if (p.is_deleted || p.entity_id !== activeEntityId) continue;
      const list = map.get(p.employee_id) ?? [];
      list.push(p);
      map.set(p.employee_id, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => b.paid_on.localeCompare(a.paid_on));
    }
    return map;
  }, [db.data.payroll_payments, activeEntityId]);

  const totalPaidThisMonth = useMemo(() => {
    return db.data.payroll_payments
      .filter(
        (p) =>
          !p.is_deleted &&
          p.entity_id === activeEntityId &&
          p.paid_on.startsWith(currMonth)
      )
      .reduce((sum, p) => sum + p.amount, 0);
  }, [db.data.payroll_payments, activeEntityId, currMonth]);

  const openPayModal = (emp: EmployeeRecord) => {
    setPayingEmp(emp);
    setPayAmount(String(emp.base_rate));
    setPayAccountId(emp.default_account_id ?? accounts[0]?.id ?? '');
    setPayDate(todayIsoDate());
    setPayNote(`Payroll · ${currMonth}`);
    setPayError(null);
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payingEmp) return;
    const numeric = Number(payAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setPayError('Enter a valid positive amount.');
      return;
    }
    const lock = localDb.isDateLocked(activeEntityId, payDate);
    if (lock) {
      setPayError(
        `Period ${lock.period_month} is locked. Reopen it in Month Close before recording payroll.`
      );
      return;
    }
    await localDb.recordPayrollPayment({
      entityId: activeEntityId,
      employeeId: payingEmp.id,
      accountId: payAccountId,
      amount: Math.round(numeric * 100) / 100,
      paidOn: payDate,
      note: payNote.trim() || `Payroll · ${payingEmp.name}`,
    });
    setPayingEmp(null);
    setExpandedEmpId(payingEmp.id);
    showToast(`Recorded ${formatMoney(numeric)} payment to ${payingEmp.name}.`);
  };

  const accMap = useMemo(() => new Map(db.data.accounts.map((a) => [a.id, a.name])), [db.data.accounts]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            Payroll · {activeEntity?.name ?? 'Select Business'}
          </h2>
          <p className="text-xs text-ink-muted">
            Every payment writes both a payroll row and a linked ledger transaction offline.
          </p>
        </div>

        {db.activeEntityId === 'all' && entities.length > 0 && (
          <select
            value={activeEntityId}
            onChange={(e) => setSelectedEntityId(e.target.value)}
            aria-label="Choose business for payroll"
            className="min-h-[40px] rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink"
          >
            {entities.map((ent) => (
              <option key={ent.id} value={ent.id}>
                {ent.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">Active Employees</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
            {employees.filter((e) => e.is_active).length}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">Paid This Month ({currMonth})</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
            {formatMoney(totalPaidThisMonth)}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">Estimated Monthly Base</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-accent">
            {formatMoney(
              employees
                .filter((e) => e.is_active)
                .reduce((sum, e) => {
                  const mult =
                    e.pay_schedule === 'weekly' ? 4 : e.pay_schedule === 'biweekly' ? 2 : 1;
                  return sum + e.base_rate * mult;
                }, 0)
            )}
          </div>
        </div>
      </div>

      {/* Employee cards / expandable payment history */}
      {employees.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-10 text-center">
          <Users className="mx-auto h-7 w-7 text-ink-muted" />
          <h3 className="mt-3 text-sm font-semibold text-ink">No employees in this entity</h3>
          <p className="mt-1 text-xs text-ink-muted">
            Add team members dynamically under Settings → Employees.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {employees.map((emp) => {
            const history = paymentsByEmp.get(emp.id) ?? [];
            const totalPaid = history.reduce((sum, p) => sum + p.amount, 0);
            const isOpen = expandedEmpId === emp.id;

            return (
              <div key={emp.id}>
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink">{emp.name}</div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      {emp.role} · {emp.pay_schedule} · Base{' '}
                      <span className="font-mono tabular-nums text-ink-secondary">
                        {formatMoney(emp.base_rate)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[11px] text-ink-muted">Total recorded</div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-ink">
                        {formatMoney(totalPaid)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openPayModal(emp)}
                      className="flex min-h-[38px] items-center gap-1 rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Pay
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedEmpId(isOpen ? null : emp.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink-muted hover:bg-surface-subtle hover:text-ink"
                      aria-label="Toggle payment history"
                    >
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-line bg-canvas px-5 py-3.5">
                    <div className="mb-2 text-xs font-semibold text-ink-secondary">
                      Payment History ({history.length})
                    </div>
                    {history.length === 0 ? (
                      <p className="text-xs text-ink-muted">No payments recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-line">
                        {history.map((p) => (
                          <div key={p.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                            <div>
                              <div className="font-medium text-ink">{p.note}</div>
                              <div className="text-ink-muted">
                                {formatShortDate(p.paid_on)} · {accMap.get(p.account_id) ?? 'Account'}
                              </div>
                            </div>
                            <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                              {formatMoney(p.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Record Payment Modal */}
      {payingEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleRecordPayment}
            className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl animate-sheet-up"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-ink">Record Payroll Payment</h3>
                <p className="text-xs text-ink-muted">{payingEmp.name} · {payingEmp.role}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayingEmp(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Amount</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-canvas px-3 font-mono text-lg font-semibold tabular-nums text-ink focus:border-accent"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Paid From Account</label>
                <select
                  required
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Payment Date</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 font-mono text-sm tabular-nums text-ink"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Note</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                />
              </div>

              {payError && (
                <div className="rounded-lg bg-outflow-soft px-3 py-2 text-xs font-medium text-outflow">
                  {payError}
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayingEmp(null)}
                className="min-h-[40px] rounded-lg border border-line px-4 text-xs font-medium text-ink hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Confirm & Save Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
