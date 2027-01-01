import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpDown,
  ArrowUpRight,
  Info,
  X,
} from 'lucide-react';
import {
  Account,
  Category,
  Entity,
  SheetMode,
  SheetPrefill,
  TransferInput,
} from '../types/finance';
import { formatNPR, getFilteredCategories, getTodayISO } from '../lib/finance';

interface AddTransactionSheetProps {
  open: boolean;
  entities: Entity[];
  accounts: Account[];
  categories: Category[];
  activeEntityId: number | 'all';
  prefill: SheetPrefill | null;
  onClose: () => void;
  onAddTransaction: (payload: {
    account_id: number;
    entity_id: number;
    category_id: number | null;
    type: 'income' | 'expense';
    amount: number;
    transaction_date: string;
    description: string;
  }) => void;
  onAddTransfer: (input: TransferInput) => void;
}

export function AddTransactionSheet({
  open,
  entities,
  accounts,
  categories,
  activeEntityId,
  prefill,
  onClose,
  onAddTransaction,
  onAddTransfer,
}: AddTransactionSheetProps) {
  const activeEntities = useMemo(
    () => entities.filter((e) => e.is_active),
    [entities]
  );

  const entityMap = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const [mode, setMode] = useState<SheetMode>('expense');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState('');

  // Income / Expense fields
  const [accountId, setAccountId] = useState<number>(accounts[0]?.id ?? 1);
  const [entityId, setEntityId] = useState<number>(activeEntities[0]?.id ?? entities[0]?.id ?? 1);
  const [categoryId, setCategoryId] = useState<number | ''>('');

  // Transfer fields
  const [fromAccountId, setFromAccountId] = useState<number>(accounts[0]?.id ?? 1);
  const [fromEntityId, setFromEntityId] = useState<number>(
    activeEntities[0]?.id ?? entities[0]?.id ?? 1
  );
  const [toAccountId, setToAccountId] = useState<number>(accounts[1]?.id ?? accounts[0]?.id ?? 1);
  const [toEntityId, setToEntityId] = useState<number>(
    activeEntities[0]?.id ?? entities[0]?.id ?? 1
  );

  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;

    const fallbackEntityId =
      activeEntityId !== 'all'
        ? activeEntityId
        : (activeEntities[0]?.id ?? entities[0]?.id ?? 1);
    const fallbackAccountId =
      accounts.find((a) => a.owner_entity_id === fallbackEntityId)?.id ??
      accounts[0]?.id ??
      1;
    const secondAccountId =
      accounts.find((a) => a.id !== fallbackAccountId)?.id ?? fallbackAccountId;

    setError('');
    setDate(getTodayISO());

    if (prefill) {
      setMode(prefill.mode);
      setAmount(prefill.amount ? String(prefill.amount) : '');
      setDescription(prefill.description ?? '');
      setFromAccountId(prefill.fromAccountId ?? fallbackAccountId);
      setFromEntityId(prefill.fromEntityId ?? fallbackEntityId);
      setToAccountId(prefill.toAccountId ?? secondAccountId);
      setToEntityId(prefill.toEntityId ?? fallbackEntityId);
      setAccountId(prefill.fromAccountId ?? fallbackAccountId);
      setEntityId(prefill.fromEntityId ?? fallbackEntityId);
    } else {
      setMode('expense');
      setAmount('');
      setDescription('');
      setAccountId(fallbackAccountId);
      setEntityId(fallbackEntityId);
      setCategoryId('');
      setFromAccountId(fallbackAccountId);
      setFromEntityId(fallbackEntityId);
      setToAccountId(secondAccountId);
      setToEntityId(accounts.find((a) => a.id === secondAccountId)?.owner_entity_id ?? fallbackEntityId);
    }
  }, [open, prefill, activeEntityId, activeEntities, entities, accounts]);

  const filteredCategories = useMemo(() => {
    if (mode === 'transfer') return [];
    return getFilteredCategories(categories, entityId, mode);
  }, [categories, entityId, mode]);

  // Keep selected category valid when entity or mode switches
  useEffect(() => {
    if (mode === 'transfer') return;
    if (categoryId === '') {
      if (filteredCategories.length > 0) {
        setCategoryId(filteredCategories[0].id);
      }
      return;
    }
    const stillValid = filteredCategories.some((c) => c.id === categoryId);
    if (!stillValid) {
      setCategoryId(filteredCategories[0]?.id ?? '');
    }
  }, [filteredCategories, categoryId, mode]);

  if (!open) return null;

  const numericAmount = Number(amount) > 0 ? Number(amount) : 0;
  const selectedAccount = accountMap.get(accountId);
  const selectedEntity = entityMap.get(entityId);
  const selectedAccountOwner = selectedAccount
    ? entityMap.get(selectedAccount.owner_entity_id)
    : undefined;

  const isCrossEntityStandard =
    mode !== 'transfer' &&
    selectedAccount &&
    selectedAccount.owner_entity_id !== entityId;

  const fromAccount = accountMap.get(fromAccountId);
  const toAccount = accountMap.get(toAccountId);
  const fromOwner = fromAccount ? entityMap.get(fromAccount.owner_entity_id) : undefined;
  const toOwner = toAccount ? entityMap.get(toAccount.owner_entity_id) : undefined;
  const fromEntity = entityMap.get(fromEntityId);
  const toEntity = entityMap.get(toEntityId);

  const handleSwapTransfer = () => {
    setFromAccountId(toAccountId);
    setToAccountId(fromAccountId);
    setFromEntityId(toEntityId);
    setToEntityId(fromEntityId);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedAmount = Number(amount);
    if (!amount.trim() || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }

    if (!date) {
      setError('Select a transaction date.');
      return;
    }

    if (mode === 'transfer') {
      if (fromAccountId === toAccountId && fromEntityId === toEntityId) {
        setError('Source and destination account & entity cannot be identical.');
        return;
      }
      onAddTransfer({
        fromAccountId,
        fromEntityId,
        toAccountId,
        toEntityId,
        amount: parsedAmount,
        transactionDate: date,
        description,
      });
      onClose();
      return;
    }

    onAddTransaction({
      account_id: accountId,
      entity_id: entityId,
      category_id: categoryId === '' ? null : categoryId,
      type: mode,
      amount: parsedAmount,
      transaction_date: date,
      description,
    });
    onClose();
  };

  const entityChoices = activeEntities.length > 0 ? activeEntities : entities;

  const transferRelationNote = (() => {
    if (mode !== 'transfer' || !fromAccount || !toAccount || !fromEntity || !toEntity) return null;
    if (fromEntityId === toEntityId) {
      if (
        fromAccount.owner_entity_id === fromEntityId &&
        toAccount.owner_entity_id === toEntityId
      ) {
        return `Internal ${fromEntity.name} transfer — cancels to NPR 0 in entity net balance.`;
      }
      return `Custody settlement for ${fromEntity.name} between ${fromOwner?.name ?? 'source'} and ${toOwner?.name ?? 'destination'} banks. Net entity impact: NPR 0.`;
    }
    return `Cross-entity transfer: deducts ${fromEntity.name} ledger and credits ${toEntity.name} ledger as two linked rows.`;
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add transaction"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] max-h-[92dvh] flex flex-col rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up"
      >
        {/* Drag handle & Header */}
        <div className="shrink-0 px-5 pt-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {mode === 'transfer'
                ? 'New transfer'
                : mode === 'income'
                  ? 'Record income'
                  : 'Record expense'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Segmented Tabs: Income / Expense / Transfer */}
          <div
            role="tablist"
            aria-label="Transaction mode"
            className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800"
          >
            {(
              [
                { key: 'income', label: 'Income', icon: ArrowDownLeft },
                { key: 'expense', label: 'Expense', icon: ArrowUpRight },
                { key: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(tab.key);
                    setError('');
                  }}
                  className={`min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? tab.key === 'income'
                        ? 'bg-emerald-700 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950'
                        : tab.key === 'expense'
                          ? 'bg-rose-700 text-white shadow-sm dark:bg-rose-500 dark:text-slate-950'
                          : 'bg-indigo-700 text-white shadow-sm dark:bg-indigo-500 dark:text-slate-950'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form id="add-transaction-form" onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {/* Amount Input */}
          <div>
            <label
              htmlFor="tx-amount"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Amount (NPR)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400 dark:text-slate-500 pointer-events-none">
                NPR
              </span>
              <input
                id="tx-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError('');
                }}
                placeholder="0"
                className="w-full h-14 pl-14 pr-4 rounded-2xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {mode !== 'transfer' ? (
            <>
              <div className="grid grid-cols-1 gap-3.5">
                {/* Physical Account */}
                <div>
                  <label
                    htmlFor="tx-account"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                  >
                    Physical account
                  </label>
                  <select
                    id="tx-account"
                    value={accountId}
                    onChange={(e) => setAccountId(Number(e.target.value))}
                    className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {accounts.map((acc) => {
                      const owner = entityMap.get(acc.owner_entity_id);
                      return (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({owner?.name ?? 'Unknown'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Owning Entity */}
                <div>
                  <label
                    htmlFor="tx-entity"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                  >
                    For entity
                  </label>
                  <select
                    id="tx-entity"
                    value={entityId}
                    onChange={(e) => setEntityId(Number(e.target.value))}
                    className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {entityChoices.map((ent) => (
                      <option key={ent.id} value={ent.id}>
                        {ent.name} ({ent.type === 'personal' ? 'Personal' : 'Business'})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Live Cross-Entity Impact Helper */}
                {isCrossEntityStandard && selectedAccountOwner && selectedEntity && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 px-3.5 py-2.5 flex items-start gap-2">
                    <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                      {mode === 'income' ? (
                        <>
                          <span className="font-semibold">{selectedAccountOwner.name}</span> will
                          hold{' '}
                          <span className="font-mono tabular-nums font-semibold">
                            {formatNPR(numericAmount)}
                          </span>{' '}
                          belonging to <span className="font-semibold">{selectedEntity.name}</span>.
                        </>
                      ) : (
                        <>
                          <span className="font-semibold">{selectedEntity.name}</span> will owe{' '}
                          <span className="font-mono tabular-nums font-semibold">
                            {formatNPR(numericAmount)}
                          </span>{' '}
                          to <span className="font-semibold">{selectedAccountOwner.name}</span>.
                        </>
                      )}
                    </p>
                  </div>
                )}

                {/* Dynamic Category Dropdown (entity + global shared only) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="tx-category"
                      className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Category
                    </label>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      {selectedEntity?.name ?? 'Entity'} + Global
                    </span>
                  </div>
                  <select
                    id="tx-category"
                    value={categoryId === '' ? '' : String(categoryId)}
                    onChange={(e) =>
                      setCategoryId(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="">Uncategorized</option>
                    {filteredCategories.map((cat) => (
                      <option key={cat.id} value={String(cat.id)}>
                        {cat.name}
                        {cat.entity_id === null ? ' (Global)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {/* From Card */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">From</p>
                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label
                      htmlFor="tr-from-account"
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      From Account
                    </label>
                    <select
                      id="tr-from-account"
                      value={fromAccountId}
                      onChange={(e) => setFromAccountId(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {accounts.map((acc) => {
                        const owner = entityMap.get(acc.owner_entity_id);
                        return (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({owner?.name ?? 'Unknown'})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="tr-from-entity"
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      From Entity
                    </label>
                    <select
                      id="tr-from-entity"
                      value={fromEntityId}
                      onChange={(e) => setFromEntityId(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {entityChoices.map((ent) => (
                        <option key={ent.id} value={ent.id}>
                          {ent.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Swap Button */}
              <div className="flex justify-center -my-1.5 relative z-10">
                <button
                  type="button"
                  onClick={handleSwapTransfer}
                  aria-label="Swap source and destination"
                  className="w-10 h-10 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-center text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>
              </div>

              {/* To Card */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">To</p>
                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label
                      htmlFor="tr-to-account"
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      To Account
                    </label>
                    <select
                      id="tr-to-account"
                      value={toAccountId}
                      onChange={(e) => setToAccountId(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {accounts.map((acc) => {
                        const owner = entityMap.get(acc.owner_entity_id);
                        return (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({owner?.name ?? 'Unknown'})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="tr-to-entity"
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                    >
                      To Entity
                    </label>
                    <select
                      id="tr-to-entity"
                      value={toEntityId}
                      onChange={(e) => setToEntityId(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    >
                      {entityChoices.map((ent) => (
                        <option key={ent.id} value={ent.id}>
                          {ent.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {transferRelationNote && (
                <div className="rounded-xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 px-3.5 py-2.5 flex items-start gap-2">
                  <Info className="w-4 h-4 text-indigo-700 dark:text-indigo-300 shrink-0 mt-0.5" />
                  <p className="text-xs leading-relaxed text-indigo-900 dark:text-indigo-200">
                    {transferRelationNote}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Date & Note */}
          <div className="grid grid-cols-1 gap-3.5">
            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="tx-note"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Note
              </label>
              <input
                id="tx-note"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  mode === 'transfer'
                    ? 'e.g. Wallet top-up or settle dues'
                    : 'e.g. Client payment, lunch, hosting bill'
                }
                className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>
          )}
        </form>

        {/* Sticky Bottom CTA */}
        <div className="shrink-0 px-5 pt-3 pb-safe border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            type="submit"
            form="add-transaction-form"
            className={`w-full min-h-[52px] mb-2 rounded-2xl text-sm font-semibold text-white dark:text-slate-950 shadow-sm active:scale-[0.99] transition-all cursor-pointer ${
              mode === 'income'
                ? 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-500 dark:hover:bg-emerald-400'
                : mode === 'expense'
                  ? 'bg-rose-700 hover:bg-rose-800 dark:bg-rose-500 dark:hover:bg-rose-400'
                  : 'bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-500 dark:hover:bg-indigo-400'
            }`}
          >
            {mode === 'transfer'
              ? 'Save linked transfer'
              : mode === 'income'
                ? 'Save income'
                : 'Save expense'}
          </button>
        </div>
      </div>
    </div>
  );
}
