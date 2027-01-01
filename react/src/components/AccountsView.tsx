import { useState } from 'react';
import {
  Banknote,
  Check,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { Account, AccountBalanceSummary, AccountType, Entity } from '../types/finance';
import { formatNPR, getEntityTone } from '../lib/finance';

interface AccountsViewProps {
  entities: Entity[];
  accountSummaries: AccountBalanceSummary[];
  activeEntityId: number | 'all';
  privacyMode: boolean;
  onAddAccount: (payload: {
    name: string;
    type: AccountType;
    owner_entity_id: number;
    opening_balance: number;
  }) => void;
  onDeleteAccount: (accountId: number) => void;
  onUpdateOpeningBalance: (accountId: number, openingBalance: number) => void;
}

const ACCOUNT_TYPES: { value: AccountType; label: string; icon: typeof Landmark }[] = [
  { value: 'bank', label: 'Bank', icon: Landmark },
  { value: 'wallet', label: 'Wallet', icon: Smartphone },
  { value: 'cash', label: 'Cash', icon: Banknote },
  { value: 'card', label: 'Card', icon: CreditCard },
];

export function AccountsView({
  entities,
  accountSummaries,
  activeEntityId,
  privacyMode,
  onAddAccount,
  onDeleteAccount,
  onUpdateOpeningBalance,
}: AccountsViewProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [ownerEntityId, setOwnerEntityId] = useState<number>(
    activeEntityId === 'all' ? (entities[0]?.id ?? 1) : activeEntityId
  );
  const [openingBalance, setOpeningBalance] = useState('');
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editOpeningValue, setEditOpeningValue] = useState('');

  const visibleSummaries =
    activeEntityId === 'all'
      ? accountSummaries
      : accountSummaries.filter((s) => s.account.owner_entity_id === activeEntityId);

  const totalBalance = visibleSummaries.reduce((sum, s) => sum + s.balance, 0);

  const handleOpenAdd = () => {
    setOwnerEntityId(activeEntityId === 'all' ? (entities[0]?.id ?? 1) : activeEntityId);
    setName('');
    setType('bank');
    setOpeningBalance('');
    setError('');
    setSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter an account name.');
      return;
    }
    const parsedBalance = openingBalance.trim() === '' ? 0 : Number(openingBalance);
    if (Number.isNaN(parsedBalance)) {
      setError('Enter a valid opening balance.');
      return;
    }
    onAddAccount({
      name: name.trim(),
      type,
      owner_entity_id: ownerEntityId,
      opening_balance: parsedBalance,
    });
    setSheetOpen(false);
  };

  const getIcon = (accType: Account['type']) => {
    return ACCOUNT_TYPES.find((t) => t.value === accType)?.icon ?? Landmark;
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-5 animate-view-enter">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Accounts
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            Total {formatNPR(totalBalance, { privacy: privacyMode })}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="min-h-[40px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add account</span>
        </button>
      </div>

      {/* Accounts cards */}
      <div className="space-y-3">
        {visibleSummaries.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No accounts for this entity yet
            </p>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="mt-3 min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Create first account
            </button>
          </div>
        ) : (
          visibleSummaries.map((summary) => {
            const Icon = getIcon(summary.account.type);
            const tone = getEntityTone(summary.account.owner_entity_id);
            const isEditing = editingId === summary.account.id;
            const typeLabel =
              ACCOUNT_TYPES.find((t) => t.value === summary.account.type)?.label ?? 'Bank';

            return (
              <div
                key={summary.account.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${tone.bg} ${tone.text}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
                        {summary.account.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {typeLabel} · Owned by {summary.ownerEntity?.name ?? 'Unknown'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-base font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {formatNPR(summary.balance, { privacy: privacyMode })}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {summary.transactionCount} tx
                    </p>
                  </div>
                </div>

                {/* Flow breakdown */}
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">Opening</p>
                    {isEditing ? (
                      <div className="flex items-center gap-1 mt-0.5">
                        <input
                          type="number"
                          inputMode="decimal"
                          value={editOpeningValue}
                          onChange={(e) => setEditOpeningValue(e.target.value)}
                          className="w-20 h-7 px-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white border border-slate-300 dark:border-slate-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                        />
                        <button
                          type="button"
                          aria-label="Save opening balance"
                          onClick={() => {
                            const val = Number(editOpeningValue);
                            if (!Number.isNaN(val)) {
                              onUpdateOpeningBalance(summary.account.id, val);
                            }
                            setEditingId(null);
                          }}
                          className="w-7 h-7 rounded-lg bg-teal-700 text-white flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <p className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200 mt-0.5 truncate">
                        {formatNPR(summary.account.opening_balance, {
                          privacy: privacyMode,
                          compact: true,
                        })}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">Inflows</p>
                    <p className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                      {formatNPR(summary.totalIn, {
                        privacy: privacyMode,
                        showSign: true,
                        compact: true,
                      })}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">Outflows</p>
                    <p className="font-mono tabular-nums font-medium text-rose-700 dark:text-rose-400 mt-0.5 truncate">
                      {formatNPR(-summary.totalOut, {
                        privacy: privacyMode,
                        showSign: true,
                        compact: true,
                      })}
                    </p>
                  </div>
                </div>

                {/* Custody note + actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {summary.foreignHeldNet === 0 ? (
                      '100% matches owner entity'
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400 font-medium">
                        {summary.foreignHeldNet > 0 ? 'Holding' : 'Advanced'}{' '}
                        {formatNPR(Math.abs(summary.foreignHeldNet), { privacy: privacyMode })}{' '}
                        for other entities
                      </span>
                    )}
                  </p>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingId(null);
                        } else {
                          setEditingId(summary.account.id);
                          setEditOpeningValue(String(summary.account.opening_balance));
                        }
                      }}
                      aria-label={`Edit opening balance for ${summary.account.name}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {isEditing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                    </button>

                    {summary.transactionCount === 0 && (
                      <button
                        type="button"
                        onClick={() => onDeleteAccount(summary.account.id)}
                        aria-label={`Delete ${summary.account.name}`}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Account Bottom Sheet */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add new account"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up pb-safe"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto my-3" />

            <form onSubmit={handleSubmit} className="px-5 pb-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">New account</h2>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close"
                  className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Account name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  placeholder="e.g. Nabil Bank, Khalti, Cash Wallet"
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Account type
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {ACCOUNT_TYPES.map((t) => {
                    const Icon = t.icon;
                    const active = type === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setType(t.value)}
                        className={`min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-1 border text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-50 border-teal-600 text-teal-800 dark:bg-teal-950/60 dark:border-teal-400 dark:text-teal-300'
                            : 'bg-white border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Owner entity
                </label>
                <select
                  value={ownerEntityId}
                  onChange={(e) => setOwnerEntityId(Number(e.target.value))}
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name} ({ent.type === 'personal' ? 'Personal' : 'Business'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Opening balance (NPR)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  placeholder="0"
                  className="w-full h-12 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

              <button
                type="submit"
                className="w-full min-h-[50px] rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
              >
                Save account
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
