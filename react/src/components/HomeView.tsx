import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Landmark,
  Smartphone,
  User,
} from 'lucide-react';
import {
  Account,
  AccountBalanceSummary,
  Category,
  Entity,
  EntitySummary,
  SettlementEntry,
  SheetPrefill,
  TabKey,
  Transaction,
} from '../types/finance';
import { formatDisplayDate, formatNPR, getEntityTone } from '../lib/finance';

interface HomeViewProps {
  entities: Entity[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  accountSummaries: AccountBalanceSummary[];
  entitySummaries: EntitySummary[];
  settlements: SettlementEntry[];
  activeEntityId: number | 'all';
  privacyMode: boolean;
  onSelectEntity: (entityId: number | 'all') => void;
  onNavigateTab: (tab: TabKey) => void;
  onOpenPrefillSheet: (prefill: SheetPrefill) => void;
}

function getAccountIcon(type: Account['type']) {
  switch (type) {
    case 'wallet':
      return Smartphone;
    case 'cash':
      return Banknote;
    case 'card':
      return CreditCard;
    default:
      return Landmark;
  }
}

export function HomeView({
  entities,
  accounts,
  categories,
  transactions,
  accountSummaries,
  entitySummaries,
  settlements,
  activeEntityId,
  privacyMode,
  onSelectEntity,
  onNavigateTab,
  onOpenPrefillSheet,
}: HomeViewProps) {
  const [expandedPairKey, setExpandedPairKey] = useState<string | null>(null);

  const totalPhysicalNetWorth = accountSummaries.reduce((sum, s) => sum + s.balance, 0);
  const totalOpeningCapital = accountSummaries.reduce(
    (sum, s) => sum + s.account.opening_balance,
    0
  );

  const scopedTransactions =
    activeEntityId === 'all'
      ? transactions
      : transactions.filter((t) => t.entity_id === activeEntityId);

  const periodIncome = scopedTransactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const periodExpense = scopedTransactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const activeEntitySummary =
    activeEntityId === 'all'
      ? null
      : entitySummaries.find((s) => s.entity.id === activeEntityId) ?? null;

  const visibleAccounts =
    activeEntityId === 'all'
      ? accountSummaries
      : accountSummaries.filter((s) => s.account.owner_entity_id === activeEntityId);

  const visibleSettlements =
    activeEntityId === 'all'
      ? settlements
      : settlements.filter(
          (s) =>
            s.holderEntityId === activeEntityId || s.beneficiaryEntityId === activeEntityId
        );

  const entityMap = new Map(entities.map((e) => [e.id, e]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const recentTransactions = [...scopedTransactions]
    .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.id - a.id)
    .slice(0, 4);

  const handleSettleClick = (entry: SettlementEntry) => {
    const holderAccounts = accounts.filter((a) => a.owner_entity_id === entry.holderEntityId);
    const beneficiaryAccounts = accounts.filter(
      (a) => a.owner_entity_id === entry.beneficiaryEntityId
    );
    const fromAccountId = holderAccounts[0]?.id ?? accounts[0]?.id;
    const toAccountId = beneficiaryAccounts[0]?.id ?? accounts[0]?.id;

    // Option 1 custody settlement: move beneficiary's own cash out of holder's bank
    // into beneficiary's own bank. Zero entity P&L impact; clears the owed matrix to 0.
    onOpenPrefillSheet({
      mode: 'transfer',
      fromAccountId,
      fromEntityId: entry.beneficiaryEntityId,
      toAccountId,
      toEntityId: entry.beneficiaryEntityId,
      amount: entry.amount,
      description: `Settlement: ${entry.holderEntity.name} to ${entry.beneficiaryEntity.name}`,
    });
  };

  return (
    <div className="px-4 pt-4 pb-6 space-y-5 animate-view-enter">
      {/* Dominant Net Worth Hero Card */}
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 dark:from-slate-800 dark:via-slate-900 dark:to-teal-950 text-white p-5 shadow-lg shadow-slate-900/15 dark:shadow-black/40 border border-slate-800/80 dark:border-slate-700/70">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-300 tracking-wide">
            {activeEntitySummary
              ? `${activeEntitySummary.entity.name} equity`
              : 'Total net worth'}
          </p>
          <span className="text-xs text-teal-300 font-medium whitespace-nowrap">
            {activeEntitySummary
              ? activeEntitySummary.entity.type === 'personal'
                ? 'Personal ledger'
                : 'Business ledger'
              : `${accounts.length} accounts · NPR`}
          </span>
        </div>

        <p className="mt-2 font-mono tabular-nums text-[30px] leading-tight font-semibold tracking-tight text-white">
          {formatNPR(
            activeEntitySummary ? activeEntitySummary.totalEquity : totalPhysicalNetWorth,
            { privacy: privacyMode }
          )}
        </p>

        <p className="mt-1 text-xs text-slate-300/90 font-mono tabular-nums">
          {activeEntitySummary
            ? `Net flow ${formatNPR(activeEntitySummary.netBalance, { privacy: privacyMode, showSign: true })} · Opening ${formatNPR(activeEntitySummary.openingCapital, { privacy: privacyMode })}`
            : `Opening ${formatNPR(totalOpeningCapital, { privacy: privacyMode })} · Net flow ${formatNPR(periodIncome - periodExpense, { privacy: privacyMode, showSign: true })}`}
        </p>

        <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-300">Income</p>
              <p className="text-sm font-mono tabular-nums font-semibold text-white truncate">
                {formatNPR(periodIncome, { privacy: privacyMode })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-300">Expense</p>
              <p className="text-sm font-mono tabular-nums font-semibold text-white truncate">
                {formatNPR(periodExpense, { privacy: privacyMode })}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Horizontally Scrollable Entity Balance Cards */}
      <section aria-label="Entity balances">
        <div className="flex items-center justify-between mb-2.5 px-0.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Entities</h2>
          {activeEntityId !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectEntity('all')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Show all
            </button>
          )}
        </div>

        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 snap-x snap-mandatory">
          {entitySummaries.map((summary) => {
            const isSelected = activeEntityId === summary.entity.id;
            const tone = getEntityTone(summary.entity.id);
            const Icon = summary.entity.type === 'personal' ? User : Building2;
            const isInactive = !summary.entity.is_active;

            return (
              <button
                key={summary.entity.id}
                type="button"
                onClick={() => onSelectEntity(isSelected ? 'all' : summary.entity.id)}
                className={`snap-start shrink-0 w-[166px] text-left rounded-2xl p-3.5 transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isSelected
                    ? 'bg-teal-50/90 dark:bg-teal-950/50 border-teal-500/70 dark:border-teal-500/70 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                } ${isInactive ? 'opacity-65' : ''}`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${tone.bg} ${tone.text}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {summary.entity.type === 'personal' ? 'Personal' : 'Business'}
                  </span>
                </div>

                <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {summary.entity.name}
                </p>

                <p
                  className={`mt-1 text-[15px] font-mono tabular-nums font-semibold truncate ${
                    summary.netBalance < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatNPR(summary.netBalance, { privacy: privacyMode, showSign: true })}
                </p>

                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                  {summary.netOwedToEntity === 0
                    ? 'Settled'
                    : summary.netOwedToEntity > 0
                      ? `Owed ${formatNPR(summary.netOwedToEntity, { privacy: privacyMode, compact: true })}`
                      : `Owes ${formatNPR(Math.abs(summary.netOwedToEntity), { privacy: privacyMode, compact: true })}`}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Who Owes Whom Settlement Alert Card */}
      <section aria-label="Who owes whom settlement matrix">
        <div className="rounded-2xl bg-amber-50/85 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-amber-200/60 dark:border-amber-800/40">
            <div className="flex items-center gap-2 min-w-0">
              <ArrowLeftRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <h2 className="text-[13px] font-semibold text-amber-950 dark:text-amber-100 truncate">
                Who Owes Whom
              </h2>
            </div>
            <span className="text-xs font-medium text-amber-800 dark:text-amber-300 shrink-0">
              {visibleSettlements.length === 0
                ? 'All clear'
                : `${visibleSettlements.length} pending`}
            </span>
          </div>

          {visibleSettlements.length === 0 ? (
            <div className="px-4 py-4 flex items-center gap-2.5 text-sm text-amber-900/90 dark:text-amber-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Every bank account matches its owning entity balance.</span>
            </div>
          ) : (
            <div className="divide-y divide-amber-200/60 dark:divide-amber-800/40">
              {visibleSettlements.map((entry) => {
                const pairKey = `${entry.holderEntityId}-${entry.beneficiaryEntityId}`;
                const isExpanded = expandedPairKey === pairKey;
                return (
                  <div key={pairKey} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedPairKey(isExpanded ? null : pairKey)}
                        className="flex-1 text-left cursor-pointer focus-visible:outline-none"
                      >
                        <p className="text-[13px] leading-snug text-slate-900 dark:text-slate-100">
                          <span className="font-semibold">{entry.holderEntity.name}</span>{' '}
                          <span className="text-slate-600 dark:text-slate-300">
                            {entry.holderEntity.type === 'personal' ? 'banks are holding' : 'owes'}
                          </span>{' '}
                          <span className="font-mono tabular-nums font-semibold text-amber-800 dark:text-amber-300">
                            {formatNPR(entry.amount, { privacy: privacyMode })}
                          </span>{' '}
                          <span className="text-slate-600 dark:text-slate-300">
                            {entry.holderEntity.type === 'personal' ? 'belonging to' : 'to'}
                          </span>{' '}
                          <span className="font-semibold">{entry.beneficiaryEntity.name}</span>
                        </p>
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          {entry.contributions.length}{' '}
                          {entry.contributions.length === 1 ? 'entry' : 'entries'}
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSettleClick(entry)}
                        className="shrink-0 min-h-[36px] px-3 rounded-xl bg-amber-900 hover:bg-amber-950 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Settle</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 pt-2.5 border-t border-amber-200/70 dark:border-amber-800/50 space-y-2">
                        {entry.contributions.map((c) => {
                          const txEntityName = entityMap.get(c.txEntityId)?.name ?? 'Unknown';
                          return (
                            <div
                              key={c.transactionId}
                              className="flex items-start justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                                  {c.description}
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                                  {c.accountName} · {txEntityName} · {formatDisplayDate(c.date)}
                                </p>
                              </div>
                              <span
                                className={`font-mono tabular-nums font-medium shrink-0 ${
                                  c.impactOnPair >= 0
                                    ? 'text-amber-800 dark:text-amber-300'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {formatNPR(c.impactOnPair, { privacy: privacyMode, showSign: true })}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Bank & Wallet Accounts List */}
      <section aria-label="Account balances">
        <div className="flex items-center justify-between mb-2.5 px-0.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {activeEntitySummary ? `${activeEntitySummary.entity.name} accounts` : 'Accounts'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('accounts')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <span>Manage</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
          {visibleAccounts.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No bank or wallet accounts owned by this entity yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('accounts')}
                className="mt-2.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Add an account
              </button>
            </div>
          ) : (
            visibleAccounts.map((summary) => {
              const Icon = getAccountIcon(summary.account.type);
              const tone = getEntityTone(summary.account.owner_entity_id);
              return (
                <button
                  key={summary.account.id}
                  type="button"
                  onClick={() => onNavigateTab('accounts')}
                  className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone.bg} ${tone.text}`}>
                      <Icon className="w-[18px] h-[18px]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {summary.account.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {summary.ownerEntity?.name ?? 'Unknown'}
                        {summary.foreignHeldNet !== 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              {summary.foreignHeldNet > 0 ? 'Holding' : 'Advanced'}{' '}
                              {formatNPR(Math.abs(summary.foreignHeldNet), {
                                privacy: privacyMode,
                                compact: true,
                              })}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                    {formatNPR(summary.balance, { privacy: privacyMode })}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Recent Activity Peek */}
      <section aria-label="Recent activity">
        <div className="flex items-center justify-between mb-2.5 px-0.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent activity</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('history')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <span>See all</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
          {recentTransactions.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No transactions recorded yet.
            </div>
          ) : (
            recentTransactions.map((tx) => {
              const acc = accountMap.get(tx.account_id);
              const ent = entityMap.get(tx.entity_id);
              const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
              const isIn = tx.type === 'income' || tx.type === 'transfer_in';
              const isTransfer = tx.type === 'transfer_in' || tx.type === 'transfer_out';
              const isMismatch = acc && acc.owner_entity_id !== tx.entity_id;

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onNavigateTab('history')}
                  className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isTransfer
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : isIn
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {isTransfer ? (
                        <ArrowLeftRight className="w-4 h-4" />
                      ) : isIn ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {tx.description}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {acc?.name ?? 'Account'} · {ent?.name ?? 'Entity'}
                        {cat ? ` · ${cat.name}` : ''}
                        {isMismatch ? ' · Cross-entity' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-mono tabular-nums font-semibold ${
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
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {formatDisplayDate(tx.transaction_date)}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
