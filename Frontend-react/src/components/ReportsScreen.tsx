import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Share2 } from 'lucide-react';
import { useAuthSync } from '../context/AuthSyncContext.tsx';
import { useLocalDb } from '../hooks/useLocalDb.ts';
import {
  computeAccountBalance,
  computeMonthCashflow,
  currentMonthKey,
  formatMoney,
  formatMonthLabel,
  formatShortDate,
  getAvailableMonths,
  getEndDateOfMonth,
} from '../lib/format.ts';
import { exportWorkbookXlsx } from '../lib/xlsxExport.ts';

export function ReportsScreen() {
  const db = useLocalDb();
  const { showToast } = useAuthSync();
  const months = useMemo(() => getAvailableMonths(db.data), [db.data]);

  const [periodMonth, setPeriodMonth] = useState<string>(currentMonthKey());
  const [scope, setScope] = useState<string>(() => db.activeEntityId);
  const [exporting, setExporting] = useState(false);

  const entities = useMemo(
    () => db.data.entities.filter((e) => !e.is_deleted),
    [db.data.entities]
  );

  const effectiveScope =
    scope === 'all' || entities.some((e) => e.id === scope) ? scope : 'all';

  const scopedEntities = useMemo(
    () =>
      effectiveScope === 'all'
        ? entities
        : entities.filter((e) => e.id === effectiveScope),
    [entities, effectiveScope]
  );

  const endDate = periodMonth === 'all' ? undefined : getEndDateOfMonth(periodMonth);

  const entitySummaries = useMemo(() => {
    return scopedEntities.map((entity) => {
      const flow =
        periodMonth === 'all'
          ? db.data.transactions
              .filter((t) => !t.is_deleted && t.entity_id === entity.id)
              .reduce(
                (acc, t) => {
                  if (t.direction === 'in') acc.income += t.amount;
                  else acc.expense += t.amount;
                  acc.count += 1;
                  return acc;
                },
                { income: 0, expense: 0, count: 0 }
              )
          : computeMonthCashflow(db.data, entity.id, periodMonth);
      const endingBalance = db.data.accounts
        .filter((a) => !a.is_deleted && a.entity_id === entity.id)
        .reduce((sum, a) => sum + computeAccountBalance(a, db.data, endDate), 0);
      return {
        entity,
        income: flow.income,
        expense: flow.expense,
        net: flow.income - flow.expense,
        count: flow.count,
        endingBalance,
      };
    });
  }, [scopedEntities, db.data, periodMonth, endDate]);

  const payrollPayments = useMemo(() => {
    const empMap = new Map(db.data.employees.map((e) => [e.id, e]));
    const entMap = new Map(db.data.entities.map((e) => [e.id, e]));
    return db.data.payroll_payments
      .filter(
        (p) =>
          !p.is_deleted &&
          (effectiveScope === 'all' || p.entity_id === effectiveScope) &&
          (periodMonth === 'all' || p.paid_on.startsWith(periodMonth))
      )
      .sort((a, b) => b.paid_on.localeCompare(a.paid_on))
      .map((p) => ({
        ...p,
        employeeName: empMap.get(p.employee_id)?.name ?? 'Staff',
        entityName: entMap.get(p.entity_id)?.name ?? '',
      }));
  }, [db.data.payroll_payments, db.data.employees, db.data.entities, effectiveScope, periodMonth]);

  const categoryTotals = useMemo(() => {
    const catMap = new Map(db.data.categories.map((c) => [c.id, c.name]));
    const bucket = new Map<string, { direction: 'in' | 'out'; amount: number; count: number }>();
    for (const tx of db.data.transactions) {
      if (tx.is_deleted) continue;
      if (effectiveScope !== 'all' && tx.entity_id !== effectiveScope) continue;
      if (periodMonth !== 'all' && !tx.occurred_on.startsWith(periodMonth)) continue;
      const name = catMap.get(tx.category_id) ?? 'Uncategorized';
      const key = `${tx.direction}:${name}`;
      const prev = bucket.get(key) ?? { direction: tx.direction, amount: 0, count: 0 };
      prev.amount += tx.amount;
      prev.count += 1;
      bucket.set(key, prev);
    }
    return Array.from(bucket.entries())
      .map(([k, v]) => ({ name: k.slice(k.indexOf(':') + 1), ...v }))
      .sort((a, b) => b.amount - a.amount);
  }, [db.data.transactions, db.data.categories, effectiveScope, periodMonth]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await exportWorkbookXlsx({
        data: db.data,
        scopeEntityId: effectiveScope,
        periodMonth,
      });
      showToast(
        res.shared
          ? `Shared ${res.fileName}`
          : `Exported ${res.fileName} (${scopedEntities.length + 2} sheets)`
      );
    } catch {
      showToast('Failed to export workbook.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls & Export action */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-5">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-accent" />
            <h2 className="text-lg font-semibold text-ink">Reports & Excel Export</h2>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Generated 100% client-side from local DB. Exports Summary + one sheet per entity + Payroll + Month Closes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={effectiveScope}
            onChange={(e) => setScope(e.target.value)}
            aria-label="Report entity scope"
            className="min-h-[40px] rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink"
          >
            <option value="all">All Entities ({entities.length} sheets)</option>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>

          <select
            value={periodMonth}
            onChange={(e) => setPeriodMonth(e.target.value)}
            aria-label="Report period month"
            className="min-h-[40px] rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink"
          >
            <option value="all">All Dates</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="flex min-h-[40px] items-center gap-2 rounded-lg bg-accent px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
              <Share2 className="h-4 w-4" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{exporting ? 'Building XLSX...' : 'Export XLSX'}</span>
          </button>
        </div>
      </div>

      {/* Sheet preview: Summary */}
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">
            Sheet Preview · Summary ({periodMonth === 'all' ? 'All Dates' : formatMonthLabel(periodMonth)})
          </h3>
          <span className="font-mono text-xs text-ink-muted">
            {scopedEntities.length + 2} workbook sheets
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs font-medium text-ink-muted">
                <th className="pb-2.5 pr-4">Entity</th>
                <th className="pb-2.5 px-3 text-right">Income</th>
                <th className="pb-2.5 px-3 text-right">Expense</th>
                <th className="pb-2.5 px-3 text-right">Net Flow</th>
                <th className="pb-2.5 px-3 text-right">Ending Balance</th>
                <th className="pb-2.5 pl-3 text-right">Entries</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {entitySummaries.map((s) => (
                <tr key={s.entity.id}>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-ink">{s.entity.name}</div>
                    <div className="text-xs text-ink-muted">
                      {s.entity.type === 'business' ? 'Business' : 'Personal'} · {s.entity.currency}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-inflow">
                    {formatMoney(s.income, s.entity.currency)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-ink">
                    {formatMoney(s.expense, s.entity.currency)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                      s.net >= 0 ? 'text-accent' : 'text-outflow'
                    }`}
                  >
                    {formatMoney(s.net, s.entity.currency, true)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-ink">
                    {formatMoney(s.endingBalance, s.entity.currency)}
                  </td>
                  <td className="pl-3 py-3 text-right font-mono text-xs tabular-nums text-ink-secondary">
                    {s.count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category & Payroll summaries side-by-side */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-5">
          <h3 className="mb-3 text-sm font-semibold text-ink">Category Totals</h3>
          {categoryTotals.length === 0 ? (
            <p className="py-4 text-xs text-ink-muted">No entries in selected period.</p>
          ) : (
            <div className="divide-y divide-line text-xs">
              {categoryTotals.map((row) => (
                <div key={`${row.direction}-${row.name}`} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-medium text-ink">{row.name}</div>
                    <div className="text-ink-muted">
                      {row.direction === 'in' ? 'Income' : 'Expense'} · {row.count} entries
                    </div>
                  </div>
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      row.direction === 'in' ? 'text-inflow' : 'text-ink'
                    }`}
                  >
                    {row.direction === 'in' ? '+' : '-'}
                    {formatMoney(row.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <h3 className="mb-3 text-sm font-semibold text-ink">
            Sheet Preview · Payroll ({payrollPayments.length})
          </h3>
          {payrollPayments.length === 0 ? (
            <p className="py-4 text-xs text-ink-muted">No payroll payments in selected period.</p>
          ) : (
            <div className="divide-y divide-line text-xs">
              {payrollPayments.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-medium text-ink">{p.employeeName}</div>
                    <div className="text-ink-muted">
                      {p.entityName} · {formatShortDate(p.paid_on)} · {p.note}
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
      </div>
    </div>
  );
}
