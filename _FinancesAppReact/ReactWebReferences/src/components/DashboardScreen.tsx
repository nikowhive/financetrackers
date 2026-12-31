import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CreditCard,
  Landmark,
  User,
  Wallet,
} from 'lucide-react';
import { localDb } from '../db/localDb.ts';
import { useLocalDb } from '../hooks/useLocalDb.ts';
import {
  computeAccountBalance,
  computeEntityTotalBalance,
  computeMonthCashflow,
  currentMonthKey,
  formatMoney,
  formatMonthLabel,
  formatShortDate,
  getAvailableMonths,
  getUnclosedPreviousMonths,
  previousMonthKey,
} from '../lib/format.ts';
import type { AppScreen } from '../shared/types.ts';

interface DashboardScreenProps {
  onNavigate: (screen: AppScreen) => void;
}

export function DashboardScreen({ onNavigate }: DashboardScreenProps) {
  const db = useLocalDb();
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());

  const entities = useMemo(
    () => db.data.entities.filter((e) => !e.is_deleted),
    [db.data.entities]
  );

  const months = useMemo(() => getAvailableMonths(db.data), [db.data]);

  const scopedEntities = useMemo(
    () =>
      db.activeEntityId === 'all'
        ? entities
        : entities.filter((e) => e.id === db.activeEntityId),
    [entities, db.activeEntityId]
  );

  const accounts = useMemo(
    () =>
      db.data.accounts.filter(
        (a) =>
          !a.is_deleted &&
          (db.activeEntityId === 'all' || a.entity_id === db.activeEntityId)
      ),
    [db.data.accounts, db.activeEntityId]
  );

  const totalCashBalance = useMemo(() => {
    return accounts.reduce((sum, a) => sum + computeAccountBalance(a, db.data), 0);
  }, [accounts, db.data]);

  const monthFlow = useMemo(
    () => computeMonthCashflow(db.data, db.activeEntityId, selectedMonth),
    [db.data, db.activeEntityId, selectedMonth]
  );

  const prevMonthKey = previousMonthKey();
  const unclosedEntities = useMemo(
    () => getUnclosedPreviousMonths(scopedEntities, db.data.month_closes, prevMonthKey),
    [scopedEntities, db.data.month_closes, prevMonthKey]
  );

  // Category spend breakdown for selected month
  const categoryBreakdown = useMemo(() => {
    const catMap = new Map(db.data.categories.map((c) => [c.id, c.name]));
    const totals = new Map<string, number>();
    for (const tx of db.data.transactions) {
      if (tx.is_deleted || tx.direction !== 'out') continue;
      if (db.activeEntityId !== 'all' && tx.entity_id !== db.activeEntityId) continue;
      if (!tx.occurred_on.startsWith(selectedMonth)) continue;
      const key = catMap.get(tx.category_id) ?? 'Other';
      totals.set(key, (totals.get(key) ?? 0) + tx.amount);
    }
    return Array.from(totals.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [db.data.transactions, db.data.categories, db.activeEntityId, selectedMonth]);

  const maxCatAmount = categoryBreakdown[0]?.amount ?? 1;

  // Monthly comparison series (last 3 months present or generated)
  const monthlySeries = useMemo(() => {
    const list: Array<{ key: string; label: string; income: number; expense: number }> = [];
    const now = new Date();
    for (let i = 2; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const flow = computeMonthCashflow(db.data, db.activeEntityId, key);
      list.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        income: flow.income,
        expense: flow.expense,
      });
    }
    return list;
  }, [db.data, db.activeEntityId]);

  const maxSeriesVal = Math.max(
    1,
    ...monthlySeries.flatMap((s) => [s.income, s.expense])
  );

  const entityMap = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  const catMap = useMemo(() => new Map(db.data.categories.map((c) => [c.id, c.name])), [db.data.categories]);

  const recentTx = useMemo(
    () =>
      db.data.transactions
        .filter(
          (t) =>
            !t.is_deleted &&
            (db.activeEntityId === 'all' || t.entity_id === db.activeEntityId)
        )
        .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.updated_at.localeCompare(a.updated_at))
        .slice(0, 7),
    [db.data.transactions, db.activeEntityId]
  );

  const accountIcon = (type: string) => {
    if (type === 'cash') return Wallet;
    if (type === 'card') return CreditCard;
    return Landmark;
  };

  return (
    <div className="space-y-6">
      {/* Month selector + automatic month-end close alert */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            {db.activeEntityId === 'all'
              ? 'Combined Books Summary'
              : entityMap.get(db.activeEntityId)?.name ?? 'Running Totals'}
          </h2>
          <p className="text-xs text-ink-muted">
            Computed reactively from local device storage — zero server round-trip.
          </p>
        </div>

        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          aria-label="Filter dashboard month"
          className="min-h-[40px] rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink focus:border-accent"
        >
          {months.map((m) => (
            <option key={m} value={m}>
              {formatMonthLabel(m)}
            </option>
          ))}
        </select>
      </div>

      {unclosedEntities.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3">
          <div className="flex items-start gap-2.5 text-sm text-warn">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <span className="font-semibold">
                {formatMonthLabel(prevMonthKey)} is ready to close
              </span>
              <span className="block text-xs text-ink-secondary">
                {unclosedEntities.map((e) => e.name).join(', ')} still open past the 1st of the month.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('month-close')}
            className="min-h-[38px] shrink-0 rounded-lg bg-ink px-3.5 text-xs font-semibold text-white hover:bg-ink/90"
          >
            Review & Close
          </button>
        </div>
      )}

      {/* Primary KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">Total Running Balance</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
            {formatMoney(totalCashBalance)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">
            Across {accounts.length} account{accounts.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Income</span>
            <ArrowDownLeft className="h-3.5 w-3.5 text-inflow" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-inflow">
            {formatMoney(monthFlow.income)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">{formatMonthLabel(selectedMonth)}</div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Expenses</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-outflow" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
            {formatMoney(monthFlow.expense)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">{monthFlow.count} entries recorded</div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">Net Cash Flow</div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              monthFlow.net >= 0 ? 'text-accent' : 'text-outflow'
            }`}
          >
            {formatMoney(monthFlow.net, 'USD', true)}
          </div>
          <div className="mt-1 text-xs text-ink-muted">
            {monthFlow.income > 0
              ? `${Math.round((monthFlow.net / monthFlow.income) * 100)}% margin`
              : 'No income yet'}
          </div>
        </div>
      </div>

      {/* All Entities breakdown when combined view is selected */}
      {db.activeEntityId === 'all' && (
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">By Entity</h3>
            <span className="text-xs text-ink-muted">{formatMonthLabel(selectedMonth)}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs font-medium text-ink-muted">
                  <th className="pb-2.5 pr-4">Entity</th>
                  <th className="pb-2.5 px-3 text-right">Income</th>
                  <th className="pb-2.5 px-3 text-right">Expense</th>
                  <th className="pb-2.5 px-3 text-right">Net</th>
                  <th className="pb-2.5 pl-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entities.map((ent) => {
                  const flow = computeMonthCashflow(db.data, ent.id, selectedMonth);
                  const bal = computeEntityTotalBalance(ent.id, db.data);
                  return (
                    <tr
                      key={ent.id}
                      onClick={() => void localDb.setActiveEntity(ent.id)}
                      className="cursor-pointer transition-colors hover:bg-canvas"
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white"
                            style={{ backgroundColor: ent.color_accent }}
                          >
                            {ent.type === 'personal' ? (
                              <User className="h-3.5 w-3.5" />
                            ) : (
                              <Building2 className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div>
                            <div className="font-medium text-ink">{ent.name}</div>
                            <div className="text-xs text-ink-muted">
                              {ent.type === 'business' ? 'Business' : 'Personal'} · {ent.currency}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-inflow">
                        {formatMoney(flow.income, ent.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-ink">
                        {formatMoney(flow.expense, ent.currency)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono text-xs font-medium tabular-nums ${
                          flow.net >= 0 ? 'text-accent' : 'text-outflow'
                        }`}
                      >
                        {formatMoney(flow.net, ent.currency, true)}
                      </td>
                      <td className="pl-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-ink">
                        {formatMoney(bal, ent.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Middle grid: Cashflow chart + Account balances */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-line bg-surface p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-ink">Income vs Expense Trend</h3>
              <p className="text-xs text-ink-muted">Last 3 months · local ledger</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-ink-secondary">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-accent" />
                Income
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-line-strong" />
                Expense
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-4">
            {monthlySeries.map((item) => {
              const inPct = Math.max(4, Math.round((item.income / maxSeriesVal) * 140));
              const outPct = Math.max(4, Math.round((item.expense / maxSeriesVal) * 140));
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedMonth(item.key)}
                  className={`group flex flex-col items-center rounded-lg p-2 transition-colors ${
                    selectedMonth === item.key ? 'bg-canvas' : 'hover:bg-canvas/70'
                  }`}
                >
                  <div className="flex h-[150px] items-end gap-2">
                    <div
                      className="w-7 rounded-t-md bg-accent transition-all duration-200"
                      style={{ height: `${inPct}px` }}
                      title={`Income: ${formatMoney(item.income)}`}
                    />
                    <div
                      className="w-7 rounded-t-md bg-line-strong transition-all duration-200 group-hover:bg-ink-muted"
                      style={{ height: `${outPct}px` }}
                      title={`Expense: ${formatMoney(item.expense)}`}
                    />
                  </div>
                  <div className="mt-2.5 text-xs font-semibold text-ink">{item.label}</div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-inflow">
                    +{formatMoney(item.income).replace('.00', '')}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-ink-muted">
                    -{formatMoney(item.expense).replace('.00', '')}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Account balances */}
        <div className="rounded-xl border border-line bg-surface p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Account Balances</h3>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-medium text-accent hover:underline"
            >
              Manage
            </button>
          </div>
          <div className="divide-y divide-line">
            {accounts.map((acc) => {
              const Icon = accountIcon(acc.type);
              const bal = computeAccountBalance(acc, db.data);
              const ent = entityMap.get(acc.entity_id);
              return (
                <div key={acc.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-ink-secondary">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">
                        {acc.name}
                      </div>
                      <div className="truncate text-xs text-ink-muted">
                        {db.activeEntityId === 'all' && ent ? `${ent.name} · ` : ''}
                        {acc.type}
                        {acc.last_four ? ` ···· ${acc.last_four}` : ''}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                      bal < 0 ? 'text-outflow' : 'text-ink'
                    }`}
                  >
                    {formatMoney(bal, acc.currency)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom grid: Top spending categories + Recent activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-line bg-surface p-5 lg:col-span-5">
          <h3 className="mb-3.5 text-sm font-semibold text-ink">
            Expenses by Category · {formatMonthLabel(selectedMonth)}
          </h3>
          {categoryBreakdown.length === 0 ? (
            <div className="flex items-center gap-2 py-6 text-xs text-ink-muted">
              <AlertCircle className="h-4 w-4" />
              <span>No expenses logged in this period.</span>
            </div>
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.map((item) => (
                <div key={item.name}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">{item.name}</span>
                    <span className="font-mono tabular-nums text-ink-secondary">
                      {formatMoney(item.amount)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className="h-full rounded-full bg-accent/80"
                      style={{ width: `${Math.max(4, Math.round((item.amount / maxCatAmount) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-surface p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Recent Ledger Activity</h3>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="text-xs font-medium text-accent hover:underline"
            >
              Open Full Ledger
            </button>
          </div>
          <div className="divide-y divide-line">
            {recentTx.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-ink">
                    {tx.note || catMap.get(tx.category_id) || 'Transaction'}
                  </div>
                  <div className="truncate text-xs text-ink-muted">
                    {db.activeEntityId === 'all' ? `${entityMap.get(tx.entity_id)?.name ?? ''} · ` : ''}
                    {catMap.get(tx.category_id) ?? 'Uncategorized'} · {formatShortDate(tx.occurred_on)}
                  </div>
                </div>
                <div
                  className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                    tx.direction === 'in' ? 'text-inflow' : 'text-ink'
                  }`}
                >
                  {tx.direction === 'in' ? '+' : '-'}
                  {formatMoney(tx.amount)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
