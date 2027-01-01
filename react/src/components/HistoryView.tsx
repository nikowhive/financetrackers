import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  Landmark,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Account, Category, Entity, Transaction } from '../types/finance';
import { formatDisplayDate, formatNPR, getEntityTone } from '../lib/finance';

interface HistoryViewProps {
  entities: Entity[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  activeEntityId: number | 'all';
  privacyMode: boolean;
  onDeleteTransaction: (txId: number) => void;
}

type HistoryFilter = 'all' | 'income' | 'expense' | 'transfer';

export function HistoryView({
  entities,
  accounts,
  categories,
  transactions,
  activeEntityId,
  privacyMode,
  onDeleteTransaction,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');
  const [selectedTxId, setSelectedTxId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const entityMap = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    return [...transactions]
      .filter((tx) => {
        if (activeEntityId !== 'all' && tx.entity_id !== activeEntityId) return false;
        if (filter === 'income' && tx.type !== 'income') return false;
        if (filter === 'expense' && tx.type !== 'expense') return false;
        if (filter === 'transfer' && tx.type !== 'transfer_in' && tx.type !== 'transfer_out') {
          return false;
        }
        if (q) {
          const accName = accountMap.get(tx.account_id)?.name.toLowerCase() ?? '';
          const entName = entityMap.get(tx.entity_id)?.name.toLowerCase() ?? '';
          const catName = tx.category_id
            ? (categoryMap.get(tx.category_id)?.name.toLowerCase() ?? '')
            : '';
          const match =
            tx.description.toLowerCase().includes(q) ||
            accName.includes(q) ||
            entName.includes(q) ||
            catName.includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.id - a.id);
  }, [transactions, activeEntityId, filter, query, accountMap, entityMap, categoryMap]);

  const groupedByDate = useMemo(() => {
    const groups: { date: string; items: Transaction[] }[] = [];
    for (const tx of filtered) {
      const last = groups[groups.length - 1];
      if (!last || last.date !== tx.transaction_date) {
        groups.push({ date: tx.transaction_date, items: [tx] });
      } else {
        last.items.push(tx);
      }
    }
    return groups;
  }, [filtered]);

  const selectedTx = selectedTxId ? transactions.find((t) => t.id === selectedTxId) ?? null : null;
  const pairedTx =
    selectedTx?.transfer_group_id
      ? transactions.find(
          (t) => t.transfer_group_id === selectedTx.transfer_group_id && t.id !== selectedTx.id
        ) ?? null
      : null;

  const filterChips: { key: HistoryFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'income', label: 'Income' },
    { key: 'expense', label: 'Expense' },
    { key: 'transfer', label: 'Transfer' },
  ];

  const closeDetail = () => {
    setSelectedTxId(null);
    setConfirmDelete(false);
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-4 animate-view-enter">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Transaction history
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {filtered.length} {filtered.length === 1 ? 'record' : 'records'}
          {activeEntityId !== 'all' && entityMap.get(activeEntityId)
            ? ` · ${entityMap.get(activeEntityId)!.name}`
            : ' · All entities'}
        </p>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search notes, banks, categories..."
          aria-label="Search transactions"
          className="w-full h-11 pl-10 pr-9 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Interactive Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5" role="group" aria-label="Transaction type filter">
        {filterChips.map((chip) => {
          const active = filter === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`min-h-[38px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-500'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Grouped Card Feed */}
      {groupedByDate.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No matching transactions
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Try switching filters or tap + below to add a new record.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map((group) => (
            <div key={group.date} className="space-y-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
                {formatDisplayDate(group.date)} · {group.date}
              </p>

              <div className="space-y-2">
                {group.items.map((tx) => {
                  const account = accountMap.get(tx.account_id);
                  const entity = entityMap.get(tx.entity_id);
                  const accountOwner = account ? entityMap.get(account.owner_entity_id) : undefined;
                  const category = tx.category_id ? categoryMap.get(tx.category_id) : null;
                  const isIn = tx.type === 'income' || tx.type === 'transfer_in';
                  const isTransfer = tx.type === 'transfer_in' || tx.type === 'transfer_out';
                  const isMismatch = account && account.owner_entity_id !== tx.entity_id;
                  const entityTone = getEntityTone(tx.entity_id);

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => {
                        setSelectedTxId(tx.id);
                        setConfirmDelete(false);
                      }}
                      className="w-full text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                              isTransfer
                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : isIn
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {isTransfer ? (
                              <ArrowLeftRight className="w-[18px] h-[18px]" />
                            ) : isIn ? (
                              <ArrowDownLeft className="w-[18px] h-[18px]" />
                            ) : (
                              <ArrowUpRight className="w-[18px] h-[18px]" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                              {tx.description}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {isTransfer
                                ? tx.type === 'transfer_in'
                                  ? 'Transfer in'
                                  : 'Transfer out'
                                : category?.name ?? 'Uncategorized'}
                            </p>
                          </div>
                        </div>

                        <p
                          className={`text-sm font-mono tabular-nums font-semibold shrink-0 pt-0.5 ${
                            isTransfer
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : isIn
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {formatNPR(isIn ? tx.amount : -tx.amount, {
                            privacy: privacyMode,
                            showSign: true,
                          })}
                        </p>
                      </div>

                      {/* Color-coded physical account & owner entity badges */}
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-[52px]">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700">
                          <Landmark className="w-3 h-3 shrink-0" />
                          <span>{account?.name ?? 'Unknown'}</span>
                          {accountOwner && (
                            <span className="text-slate-400 dark:text-slate-500">
                              ({accountOwner.name})
                            </span>
                          )}
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border ${entityTone.bg} ${entityTone.text} ${entityTone.border}`}
                        >
                          <Building2 className="w-3 h-3 shrink-0" />
                          <span>{entity?.name ?? 'Unknown'}</span>
                        </span>

                        {isMismatch && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
                            <ArrowLeftRight className="w-3 h-3 shrink-0" />
                            <span>Cross-entity</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Transaction Detail Bottom Sheet */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[2px] animate-fade-in"
          onClick={closeDetail}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Transaction details"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto my-3" />

            <div className="px-5 pb-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {selectedTx.type === 'transfer_in'
                      ? 'Transfer In'
                      : selectedTx.type === 'transfer_out'
                        ? 'Transfer Out'
                        : selectedTx.type === 'income'
                          ? 'Income'
                          : 'Expense'}
                    {' · '}
                    {selectedTx.transaction_date}
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedTx.description}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeDetail}
                  aria-label="Close details"
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-4 text-center">
                <p
                  className={`font-mono tabular-nums text-2xl font-bold ${
                    selectedTx.type === 'income'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : selectedTx.type === 'expense'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-indigo-700 dark:text-indigo-300'
                  }`}
                >
                  {formatNPR(
                    selectedTx.type === 'income' || selectedTx.type === 'transfer_in'
                      ? selectedTx.amount
                      : -selectedTx.amount,
                    { privacy: privacyMode, showSign: true }
                  )}
                </p>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Physical account</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 text-right">
                    {accountMap.get(selectedTx.account_id)?.name ?? 'Unknown'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Account owned by</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 text-right">
                    {(() => {
                      const acc = accountMap.get(selectedTx.account_id);
                      return acc ? entityMap.get(acc.owner_entity_id)?.name ?? 'Unknown' : 'Unknown';
                    })()}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Ledger entity</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 text-right">
                    {entityMap.get(selectedTx.entity_id)?.name ?? 'Unknown'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Category</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100 text-right">
                    {selectedTx.category_id
                      ? categoryMap.get(selectedTx.category_id)?.name ?? 'Uncategorized'
                      : selectedTx.transfer_group_id
                        ? 'Transfer (paired)'
                        : 'Uncategorized'}
                  </dd>
                </div>
                {pairedTx && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Linked transfer leg</dt>
                    <dd className="font-medium text-indigo-700 dark:text-indigo-300 text-right">
                      {pairedTx.type === 'transfer_in' ? 'To ' : 'From '}
                      {accountMap.get(pairedTx.account_id)?.name ?? 'Account'} (
                      {entityMap.get(pairedTx.entity_id)?.name ?? 'Entity'})
                    </dd>
                  </div>
                )}
              </dl>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full min-h-[48px] rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {pairedTx ? 'Delete linked transfer (both rows)' : 'Delete transaction'}
                  </span>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[48px] rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTransaction(selectedTx.id);
                      closeDetail();
                    }}
                    className="min-h-[48px] rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Confirm delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
