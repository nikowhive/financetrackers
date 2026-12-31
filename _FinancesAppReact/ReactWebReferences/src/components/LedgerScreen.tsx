import { useMemo, useState, type FormEvent } from 'react';
import { ArrowLeftRight, Lock, Pencil, Search, Trash2, X } from 'lucide-react';
import { useAuthSync } from '../context/AuthSyncContext.tsx';
import { localDb } from '../db/localDb.ts';
import { useLocalDb } from '../hooks/useLocalDb.ts';
import {
  formatMoney,
  formatShortDate,
  isRecordPending,
} from '../lib/format.ts';
import type { TransactionRecord } from '../shared/types.ts';

export function LedgerScreen() {
  const db = useLocalDb();
  const { showToast } = useAuthSync();

  const [search, setSearch] = useState('');
  const [accountFilter, setAccountFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'in' | 'out' | 'transfer'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const entityMap = useMemo(
    () => new Map(db.data.entities.map((e) => [e.id, e])),
    [db.data.entities]
  );
  const accountMap = useMemo(
    () => new Map(db.data.accounts.map((a) => [a.id, a])),
    [db.data.accounts]
  );
  const catMap = useMemo(
    () => new Map(db.data.categories.map((c) => [c.id, c])),
    [db.data.categories]
  );
  const empMap = useMemo(
    () => new Map(db.data.employees.map((e) => [e.id, e])),
    [db.data.employees]
  );

  const scopedAccounts = useMemo(
    () =>
      db.data.accounts.filter(
        (a) =>
          !a.is_deleted &&
          (db.activeEntityId === 'all' || a.entity_id === db.activeEntityId)
      ),
    [db.data.accounts, db.activeEntityId]
  );

  const scopedCategories = useMemo(
    () =>
      db.data.categories.filter(
        (c) =>
          !c.is_deleted &&
          !c.parent_id &&
          (db.activeEntityId === 'all' || c.entity_id === db.activeEntityId)
      ),
    [db.data.categories, db.activeEntityId]
  );

  const scopedEmployees = useMemo(
    () =>
      db.data.employees.filter(
        (e) =>
          !e.is_deleted &&
          (db.activeEntityId === 'all' || e.entity_id === db.activeEntityId)
      ),
    [db.data.employees, db.activeEntityId]
  );

  type LedgerItem =
    | { kind: 'tx'; date: string; id: string; entityId: string; tx: TransactionRecord }
    | {
        kind: 'transfer';
        date: string;
        id: string;
        entityId: string;
        fromName: string;
        toName: string;
        amount: number;
        note: string;
      };

  const rows = useMemo<LedgerItem[]>(() => {
    const q = search.trim().toLowerCase();
    const list: LedgerItem[] = [];

    if (directionFilter !== 'transfer') {
      for (const tx of db.data.transactions) {
        if (tx.is_deleted) continue;
        if (db.activeEntityId !== 'all' && tx.entity_id !== db.activeEntityId) continue;
        if (directionFilter !== 'all' && tx.direction !== directionFilter) continue;
        if (accountFilter !== 'all' && tx.account_id !== accountFilter) continue;
        if (categoryFilter !== 'all' && tx.category_id !== categoryFilter) continue;
        if (employeeFilter !== 'all' && tx.employee_id !== employeeFilter) continue;
        if (dateFrom && tx.occurred_on < dateFrom) continue;
        if (dateTo && tx.occurred_on > dateTo) continue;

        if (q) {
          const hay = [
            tx.note,
            catMap.get(tx.category_id)?.name ?? '',
            accountMap.get(tx.account_id)?.name ?? '',
            tx.employee_id ? empMap.get(tx.employee_id)?.name ?? '' : '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({ kind: 'tx', date: tx.occurred_on, id: tx.id, entityId: tx.entity_id, tx });
      }
    }

    if ((directionFilter === 'all' || directionFilter === 'transfer') && categoryFilter === 'all' && employeeFilter === 'all') {
      for (const tr of db.data.transfers) {
        if (tr.is_deleted) continue;
        if (db.activeEntityId !== 'all' && tr.entity_id !== db.activeEntityId) continue;
        if (accountFilter !== 'all' && tr.from_account_id !== accountFilter && tr.to_account_id !== accountFilter) continue;
        if (dateFrom && tr.occurred_on < dateFrom) continue;
        if (dateTo && tr.occurred_on > dateTo) continue;
        if (q) {
          const hay = `${tr.note} ${accountMap.get(tr.from_account_id)?.name ?? ''} ${accountMap.get(tr.to_account_id)?.name ?? ''} transfer`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({
          kind: 'transfer',
          date: tr.occurred_on,
          id: tr.id,
          entityId: tr.entity_id,
          fromName: accountMap.get(tr.from_account_id)?.name ?? 'Account',
          toName: accountMap.get(tr.to_account_id)?.name ?? 'Account',
          amount: tr.amount,
          note: tr.note,
        });
      }
    }

    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [
    db.data.transactions,
    db.data.transfers,
    db.activeEntityId,
    directionFilter,
    accountFilter,
    categoryFilter,
    employeeFilter,
    dateFrom,
    dateTo,
    search,
    catMap,
    accountMap,
    empMap,
  ]);

  const totals = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const r of rows) {
      if (r.kind === 'tx') {
        if (r.tx.direction === 'in') inflow += r.tx.amount;
        else outflow += r.tx.amount;
      }
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [rows]);

  const openEdit = (tx: TransactionRecord) => {
    setEditingTx(tx);
    setEditAmount(String(tx.amount));
    setEditNote(tx.note);
    setEditDate(tx.occurred_on);
    setEditError(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    const numeric = Number(editAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setEditError('Enter a valid positive amount.');
      return;
    }
    const origLock = localDb.isDateLocked(editingTx.entity_id, editingTx.occurred_on);
    const newLock = localDb.isDateLocked(editingTx.entity_id, editDate);
    if (origLock || newLock) {
      setEditError(
        `Period ${(origLock ?? newLock)!.period_month} is closed. Reopen it in Month Close before editing.`
      );
      return;
    }
    await localDb.writeRecord('transactions', {
      ...editingTx,
      amount: Math.round(numeric * 100) / 100,
      note: editNote.trim(),
      occurred_on: editDate,
    });
    setEditingTx(null);
    showToast('Transaction updated locally.');
  };

  const handleDeleteTx = async (tx: TransactionRecord) => {
    const lock = localDb.isDateLocked(tx.entity_id, tx.occurred_on);
    if (lock) {
      showToast(`Period ${lock.period_month} is closed. Reopen it to delete entries.`);
      return;
    }
    await localDb.softDeleteRecord('transactions', tx.id);
    showToast('Entry removed (soft-deleted & queued).');
  };

  const clearFilters = () => {
    setSearch('');
    setAccountFilter('all');
    setCategoryFilter('all');
    setEmployeeFilter('all');
    setDirectionFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  return (
    <div className="space-y-5">
      {/* Filters panel */}
      <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes, categories, accounts, staff..."
              className="min-h-[40px] w-full rounded-lg border border-line bg-canvas pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-surface-subtle p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'in', label: 'In' },
                { id: 'out', label: 'Out' },
                { id: 'transfer', label: 'Transfers' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDirectionFilter(f.id)}
                className={`min-h-[32px] rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  directionFilter === f.id
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            aria-label="Filter by account"
            className="min-h-[38px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
          >
            <option value="all">All accounts</option>
            {scopedAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="min-h-[38px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
          >
            <option value="all">All categories</option>
            {scopedCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            aria-label="Filter by employee"
            className="min-h-[38px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
          >
            <option value="all">All employees</option>
            {scopedEmployees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="min-h-[38px] rounded-lg border border-line bg-surface px-2.5 font-mono text-xs tabular-nums text-ink"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="min-h-[38px] rounded-lg border border-line bg-surface px-2.5 font-mono text-xs tabular-nums text-ink"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 text-ink-secondary">
            <span>{rows.length} entries</span>
            <span>
              In: <span className="font-mono font-semibold tabular-nums text-inflow">{formatMoney(totals.inflow)}</span>
            </span>
            <span>
              Out: <span className="font-mono font-semibold tabular-nums text-ink">{formatMoney(totals.outflow)}</span>
            </span>
            <span>
              Net:{' '}
              <span className={`font-mono font-semibold tabular-nums ${totals.net >= 0 ? 'text-accent' : 'text-outflow'}`}>
                {formatMoney(totals.net, 'USD', true)}
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="font-medium text-accent hover:underline"
          >
            Reset filters
          </button>
        </div>
      </div>

      {/* Ledger table */}
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        {rows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-ink">No matching ledger entries</p>
            <p className="mt-1 text-xs text-ink-muted">
              Try adjusting your filters or record a new transaction in Quick Entry.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas text-xs font-medium text-ink-muted">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description & Category</th>
                  <th className="hidden px-4 py-3 md:table-cell">Account</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => {
                  const locked = Boolean(localDb.isDateLocked(row.entityId, row.date));
                  if (row.kind === 'transfer') {
                    return (
                      <tr key={`tr-${row.id}`} className="hover:bg-canvas/70">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-secondary">
                          {formatShortDate(row.date)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 font-medium text-ink">
                            <ArrowLeftRight className="h-3.5 w-3.5 text-ink-muted" />
                            <span>{row.note || 'Internal transfer'}</span>
                          </div>
                          <div className="text-xs text-ink-muted">
                            {row.fromName} → {row.toName}
                            {locked ? ' · Locked' : ''}
                          </div>
                        </td>
                        <td className="hidden px-4 py-3 text-xs text-ink-secondary md:table-cell">
                          Transfer
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-ink-secondary">
                          {formatMoney(row.amount)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {locked ? (
                            <Lock className="ml-auto h-3.5 w-3.5 text-ink-muted" />
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await localDb.softDeleteRecord('transfers', row.id);
                                showToast('Transfer removed.');
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-outflow-soft hover:text-outflow"
                              aria-label="Delete transfer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  }

                  const tx = row.tx;
                  const syncState = isRecordPending('transactions', tx.id, db.outbox);
                  const cat = catMap.get(tx.category_id);
                  const sub = tx.subcategory_id ? catMap.get(tx.subcategory_id) : null;
                  const emp = tx.employee_id ? empMap.get(tx.employee_id) : null;
                  const ent = entityMap.get(tx.entity_id);

                  return (
                    <tr key={`tx-${tx.id}`} className="hover:bg-canvas/70">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-secondary">
                        {formatShortDate(tx.occurred_on)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                          <span>{tx.note || cat?.name || 'Entry'}</span>
                          {syncState === 'rejected' && (
                            <span className="text-[11px] font-semibold text-outflow">· Review</span>
                          )}
                          {syncState === 'pending' && (
                            <span className="text-[11px] font-semibold text-warn">· Queued</span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-muted">
                          {db.activeEntityId === 'all' && ent ? `${ent.name} · ` : ''}
                          {cat?.name ?? 'Uncategorized'}
                          {sub ? ` / ${sub.name}` : ''}
                          {emp ? ` · ${emp.name}` : ''}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-ink-secondary md:table-cell">
                        {accountMap.get(tx.account_id)?.name ?? 'Account'}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums ${
                          tx.direction === 'in' ? 'text-inflow' : 'text-ink'
                        }`}
                      >
                        {tx.direction === 'in' ? '+' : '-'}
                        {formatMoney(tx.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {locked ? (
                          <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                            <Lock className="h-3.5 w-3.5" />
                            Locked
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(tx)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-subtle hover:text-ink"
                              aria-label="Edit transaction"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTx(tx)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-outflow-soft hover:text-outflow"
                              aria-label="Delete transaction"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl animate-sheet-up"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">Edit Transaction</h3>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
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
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-canvas px-3 font-mono text-base tabular-nums text-ink focus:border-accent"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Date</label>
                <input
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm tabular-nums text-ink focus:border-accent"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Note</label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink focus:border-accent"
                />
              </div>
              {editError && (
                <div className="rounded-lg bg-outflow-soft px-3 py-2 text-xs font-medium text-outflow">
                  {editError}
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="min-h-[40px] rounded-lg border border-line px-4 text-xs font-medium text-ink hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
