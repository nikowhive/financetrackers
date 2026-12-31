import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Check,
  Lock,
  UserRound,
} from 'lucide-react';
import { useAuthSync } from '../context/AuthSyncContext.tsx';
import { generateId, localDb } from '../db/localDb.ts';
import { useLocalDb } from '../hooks/useLocalDb.ts';
import { formatMoney, formatShortDate, todayIsoDate } from '../lib/format.ts';
import type { AppScreen, EntryDirection, QuickEntryPrefill } from '../shared/types.ts';

interface QuickEntryScreenProps {
  prefill: QuickEntryPrefill | null;
  onClearPrefill: () => void;
  onNavigate: (screen: AppScreen) => void;
}

type EntryMode = EntryDirection | 'transfer';

export function QuickEntryScreen({
  prefill,
  onClearPrefill,
  onNavigate,
}: QuickEntryScreenProps) {
  const db = useLocalDb();
  const { showToast, isOnline } = useAuthSync();

  const entities = useMemo(
    () => db.data.entities.filter((e) => !e.is_deleted),
    [db.data.entities]
  );

  // If global switcher is "all", default Quick Entry to the first entity
  const [selectedEntityId, setSelectedEntityId] = useState<string>(() => {
    if (prefill?.entityId) return prefill.entityId;
    return db.activeEntityId !== 'all' ? db.activeEntityId : entities[0]?.id ?? '';
  });

  useEffect(() => {
    if (prefill?.entityId) {
      setSelectedEntityId(prefill.entityId);
    } else if (db.activeEntityId !== 'all') {
      setSelectedEntityId(db.activeEntityId);
    } else if (!entities.some((e) => e.id === selectedEntityId) && entities[0]) {
      setSelectedEntityId(entities[0].id);
    }
  }, [db.activeEntityId, entities, prefill?.entityId, selectedEntityId]);

  const accounts = useMemo(
    () => db.data.accounts.filter((a) => !a.is_deleted && a.entity_id === selectedEntityId),
    [db.data.accounts, selectedEntityId]
  );

  const [mode, setMode] = useState<EntryMode>(prefill?.direction ?? 'out');
  const [amount, setAmount] = useState(prefill?.amount ?? '');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [note, setNote] = useState(prefill?.note ?? '');
  const [occurredOn, setOccurredOn] = useState(todayIsoDate());
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parentCategories = useMemo(
    () =>
      db.data.categories.filter(
        (c) =>
          !c.is_deleted &&
          c.entity_id === selectedEntityId &&
          !c.parent_id &&
          (c.direction === 'both' || c.direction === (mode === 'transfer' ? 'out' : mode))
      ),
    [db.data.categories, selectedEntityId, mode]
  );

  const subCategories = useMemo(
    () =>
      db.data.categories.filter(
        (c) => !c.is_deleted && c.entity_id === selectedEntityId && c.parent_id === categoryId
      ),
    [db.data.categories, selectedEntityId, categoryId]
  );

  const employees = useMemo(
    () =>
      db.data.employees.filter(
        (e) => !e.is_deleted && e.is_active && e.entity_id === selectedEntityId
      ),
    [db.data.employees, selectedEntityId]
  );

  const selectedCategory = db.data.categories.find((c) => c.id === categoryId);
  const selectedSubCategory = db.data.categories.find((c) => c.id === subcategoryId);
  const isPayrollCategory = Boolean(
    selectedCategory?.is_payroll || selectedSubCategory?.is_payroll
  );

  // Sync defaults when entity or mode changes
  useEffect(() => {
    const lastAcc = db.lastUsedAccounts[selectedEntityId];
    if (prefill?.accountId && accounts.some((a) => a.id === prefill.accountId)) {
      setAccountId(prefill.accountId);
    } else if (lastAcc && accounts.some((a) => a.id === lastAcc)) {
      setAccountId(lastAcc);
    } else if (accounts[0]) {
      setAccountId(accounts[0].id);
    } else {
      setAccountId('');
    }
    const other = accounts.find((a) => a.id !== (lastAcc || accounts[0]?.id));
    setToAccountId(other?.id ?? accounts[1]?.id ?? '');
  }, [selectedEntityId, accounts, db.lastUsedAccounts, prefill?.accountId]);

  useEffect(() => {
    if (prefill?.categoryId && parentCategories.some((c) => c.id === prefill.categoryId)) {
      setCategoryId(prefill.categoryId);
    } else if (!parentCategories.some((c) => c.id === categoryId)) {
      setCategoryId(parentCategories[0]?.id ?? '');
      setSubcategoryId('');
    }
  }, [parentCategories, categoryId, prefill?.categoryId]);

  useEffect(() => {
    if (prefill) {
      if (prefill.direction) setMode(prefill.direction);
      if (prefill.amount !== undefined) setAmount(prefill.amount);
      if (prefill.note !== undefined) setNote(prefill.note);
      if (prefill.source) {
        setSavedBanner(`Opened from ${prefill.source} — review and save.`);
      }
      onClearPrefill();
    }
  }, [prefill, onClearPrefill]);

  const lockedMonth = selectedEntityId ? localDb.isDateLocked(selectedEntityId, occurredOn) : null;
  const activeEntity = entities.find((e) => e.id === selectedEntityId);

  const recentEntries = useMemo(() => {
    return db.data.transactions
      .filter((t) => !t.is_deleted && t.entity_id === selectedEntityId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, 5);
  }, [db.data.transactions, selectedEntityId]);

  const catMap = useMemo(
    () => new Map(db.data.categories.map((c) => [c.id, c.name])),
    [db.data.categories]
  );
  const accMap = useMemo(
    () => new Map(db.data.accounts.map((a) => [a.id, a.name])),
    [db.data.accounts]
  );

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedBanner(null);

    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setErrorMsg('Enter an amount greater than zero.');
      return;
    }
    if (!selectedEntityId || !accountId) {
      setErrorMsg('Select an entity and account first.');
      return;
    }
    if (lockedMonth) {
      setErrorMsg(
        `Period ${lockedMonth.period_month} is locked. Reopen the month in Month Close before saving entries.`
      );
      return;
    }

    if (mode === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        setErrorMsg('Choose two different accounts for a transfer.');
        return;
      }
      await localDb.writeRecord('transfers', {
        id: generateId(),
        entity_id: selectedEntityId,
        from_account_id: accountId,
        to_account_id: toAccountId,
        amount: Math.round(numeric * 100) / 100,
        occurred_on: occurredOn,
        note: note.trim() || 'Account transfer',
      });
      await localDb.setLastUsedAccount(selectedEntityId, accountId);
      setSavedBanner(
        `Saved transfer of ${formatMoney(numeric, activeEntity?.currency)} ${isOnline ? 'and syncing' : 'to offline queue'}.`
      );
      showToast('Transfer saved locally');
    } else if (isPayrollCategory && employeeId) {
      await localDb.recordPayrollPayment({
        entityId: selectedEntityId,
        employeeId,
        accountId,
        amount: Math.round(numeric * 100) / 100,
        paidOn: occurredOn,
        note: note.trim() || `Payroll · ${employees.find((em) => em.id === employeeId)?.name ?? 'Staff'}`,
      });
      setSavedBanner(
        `Saved payroll payment of ${formatMoney(numeric, activeEntity?.currency)} locally.`
      );
      showToast('Payroll payment & ledger entry saved');
    } else {
      await localDb.writeRecord('transactions', {
        id: generateId(),
        entity_id: selectedEntityId,
        account_id: accountId,
        category_id: categoryId,
        subcategory_id: subcategoryId || null,
        employee_id: isPayrollCategory && employeeId ? employeeId : null,
        direction: mode,
        amount: Math.round(numeric * 100) / 100,
        occurred_on: occurredOn,
        note: note.trim() || (catMap.get(categoryId) ?? (mode === 'in' ? 'Income' : 'Expense')),
        month_close_id: null,
      });
      await localDb.setLastUsedAccount(selectedEntityId, accountId);
      setSavedBanner(
        `Saved ${mode === 'in' ? 'income' : 'expense'} of ${formatMoney(numeric, activeEntity?.currency)} ${isOnline ? '— queued & syncing' : '— queued offline'}.`
      );
      showToast('Entry saved to local database');
    }

    setAmount('');
    setNote('');
    setEmployeeId('');
  };

  if (entities.length === 0) {
    return (
      <div className="rounded-xl border border-line bg-surface p-8 text-center">
        <h2 className="text-lg font-semibold text-ink">No books configured yet</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Create your first business or personal entity in Settings to start recording entries.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="mt-4 min-h-[44px] rounded-lg bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-hover"
        >
          Open Settings
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Main entry form */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-line bg-surface p-5 sm:p-6 lg:col-span-7"
      >
        {/* Direction segmented control */}
        <div className="mb-5 grid grid-cols-3 gap-1 rounded-lg bg-surface-subtle p-1">
          {(
            [
              { id: 'out', label: 'Money Out', icon: ArrowUpRight },
              { id: 'in', label: 'Money In', icon: ArrowDownLeft },
              { id: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id);
                  setErrorMsg(null);
                }}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? item.id === 'out'
                      ? 'bg-surface text-outflow shadow-xs'
                      : item.id === 'in'
                        ? 'bg-surface text-inflow shadow-xs'
                        : 'bg-surface text-ink shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Amount Hero Field */}
        <div className="mb-5">
          <label
            htmlFor="qe-amount"
            className="mb-1.5 flex items-center justify-between text-xs font-medium text-ink-secondary"
          >
            <span>Amount ({activeEntity?.currency ?? 'USD'})</span>
            <span className="text-ink-muted">Instant local write</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-2xl font-medium text-ink-muted">
              $
            </span>
            <input
              id="qe-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="min-h-[68px] w-full rounded-xl border border-line bg-canvas pl-10 pr-4 font-mono text-3xl font-semibold tracking-tight tabular-nums text-ink placeholder:text-ink-muted/60 focus:border-accent focus:bg-surface"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['25', '100', '250', '500', '1200'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(preset)}
                className="min-h-[34px] rounded-md border border-line bg-surface px-3 font-mono text-xs tabular-nums text-ink-secondary hover:border-line-strong hover:text-ink"
              >
                +${preset}
              </button>
            ))}
          </div>
        </div>

        {/* Entity + Date */}
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {db.activeEntityId === 'all' && (
            <div>
              <label htmlFor="qe-entity" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Entity / Book
              </label>
              <select
                id="qe-entity"
                value={selectedEntityId}
                onChange={(e) => setSelectedEntityId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
              >
                {entities.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={db.activeEntityId === 'all' ? '' : 'sm:col-span-2'}>
            <label htmlFor="qe-date" className="mb-1.5 block text-xs font-medium text-ink-secondary">
              Date
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="qe-date"
                type="date"
                required
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-line bg-surface pl-9 pr-3 font-mono text-sm tabular-nums text-ink focus:border-accent"
              />
            </div>
          </div>
        </div>

        {/* Locked Month Warning */}
        {lockedMonth && (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-warn/30 bg-warn-soft px-3.5 py-2.5 text-xs text-warn">
            <div className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>{lockedMonth.period_month} is closed.</strong> Backdated edits are locked for this entity.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('month-close')}
              className="shrink-0 font-semibold underline"
            >
              Reopen
            </button>
          </div>
        )}

        {/* Accounts */}
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className={mode === 'transfer' ? '' : 'sm:col-span-2'}>
            <label htmlFor="qe-account" className="mb-1.5 block text-xs font-medium text-ink-secondary">
              {mode === 'transfer' ? 'From account' : 'Account'}
            </label>
            <select
              id="qe-account"
              required
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.type})
                </option>
              ))}
            </select>
          </div>

          {mode === 'transfer' && (
            <div>
              <label htmlFor="qe-to-account" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                To account
              </label>
              <select
                id="qe-to-account"
                required
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
              >
                {accounts
                  .filter((a) => a.id !== accountId)
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* Category + Sub-category (hidden for transfers) */}
        {mode !== 'transfer' && (
          <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className={subCategories.length > 0 ? '' : 'sm:col-span-2'}>
              <label htmlFor="qe-cat" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Category
              </label>
              <select
                id="qe-cat"
                required
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubcategoryId('');
                  setEmployeeId('');
                }}
                className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
              >
                {parentCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                    {cat.is_payroll ? ' (Payroll)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {subCategories.length > 0 && (
              <div>
                <label htmlFor="qe-subcat" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Sub-category
                </label>
                <select
                  id="qe-subcat"
                  value={subcategoryId}
                  onChange={(e) => setSubcategoryId(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
                >
                  <option value="">None</option>
                  {subCategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Employee Picker — shown ONLY when category is Payroll */}
        {mode !== 'transfer' && isPayrollCategory && (
          <div className="mb-4 rounded-xl border border-accent/25 bg-accent-soft p-3.5">
            <label
              htmlFor="qe-emp"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-accent"
            >
              <UserRound className="h-3.5 w-3.5" />
              <span>Employee (Payroll linked)</span>
            </label>
            <select
              id="qe-emp"
              value={employeeId}
              onChange={(e) => {
                const id = e.target.value;
                setEmployeeId(id);
                const emp = employees.find((em) => em.id === id);
                if (emp && !amount) {
                  setAmount(String(emp.base_rate));
                }
              }}
              className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
            >
              <option value="">Select employee...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} — {emp.role} ({formatMoney(emp.base_rate)})
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-ink-secondary">
              Selecting an employee records both the ledger entry and a linked payroll payment row.
            </p>
          </div>
        )}

        {/* Note */}
        <div className="mb-5">
          <label htmlFor="qe-note" className="mb-1.5 block text-xs font-medium text-ink-secondary">
            Note (optional)
          </label>
          <input
            id="qe-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              mode === 'transfer'
                ? 'e.g. Monthly tax reserve transfer'
                : mode === 'in'
                  ? 'e.g. Client invoice #1042'
                  : 'e.g. Supplies, software renewal, coffee beans'
            }
            className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-lg border border-outflow/30 bg-outflow-soft px-3.5 py-2.5 text-xs font-medium text-outflow">
            {errorMsg}
          </div>
        )}

        {savedBanner && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-accent/25 bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-accent">
            <Check className="h-4 w-4 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}

        <button
          type="submit"
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:scale-[0.99]"
        >
          {mode === 'transfer'
            ? 'Save Transfer'
            : mode === 'in'
              ? 'Save Income'
              : 'Save Expense'}
        </button>
      </form>

      {/* Right sidebar: Recent local entries for instant confirmation */}
      <aside className="flex flex-col gap-5 lg:col-span-5">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">
              Recent · {activeEntity?.name}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="text-xs font-medium text-accent hover:underline"
            >
              View Ledger
            </button>
          </div>

          {recentEntries.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">
              No transactions yet in this book.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {recentEntries.map((tx) => {
                const isPending = db.outbox.some(
                  (o) => o.table_name === 'transactions' && o.record_id === tx.id && o.status !== 'rejected'
                );
                const isRejected = db.outbox.some(
                  (o) => o.table_name === 'transactions' && o.record_id === tx.id && o.status === 'rejected'
                );
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">
                        {tx.note || catMap.get(tx.category_id) || 'Entry'}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                        <span>{accMap.get(tx.account_id) ?? 'Account'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(tx.occurred_on)}</span>
                        {isRejected && (
                          <span className="font-medium text-outflow">· Needs review</span>
                        )}
                        {!isRejected && isPending && (
                          <span className="font-medium text-warn">· Queued</span>
                        )}
                      </div>
                    </div>
                    <div
                      className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                        tx.direction === 'in' ? 'text-inflow' : 'text-ink'
                      }`}
                    >
                      {tx.direction === 'in' ? '+' : '-'}
                      {formatMoney(tx.amount, activeEntity?.currency)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <h3 className="text-sm font-semibold text-ink">Quick Shortcuts</h3>
          <p className="mt-1 text-xs text-ink-secondary">
            Jump straight to running balances, payroll payouts, or month-end close for {activeEntity?.name}.
          </p>
          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="min-h-[42px] rounded-lg border border-line bg-canvas px-3 text-left text-xs font-semibold text-ink hover:border-line-strong"
            >
              View Running Totals
            </button>
            <button
              type="button"
              onClick={() => onNavigate('payroll')}
              className="min-h-[42px] rounded-lg border border-line bg-canvas px-3 text-left text-xs font-semibold text-ink hover:border-line-strong"
            >
              Record Payroll
            </button>
            <button
              type="button"
              onClick={() => onNavigate('month-close')}
              className="min-h-[42px] rounded-lg border border-line bg-canvas px-3 text-left text-xs font-semibold text-ink hover:border-line-strong"
            >
              Month-End Close
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="min-h-[42px] rounded-lg border border-line bg-canvas px-3 text-left text-xs font-semibold text-ink hover:border-line-strong"
            >
              Export Excel (.xlsx)
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
