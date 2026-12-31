import * as XLSX from 'xlsx';
import type { DatasetSnapshot } from '../shared/types.ts';
import { computeAccountBalance, computeMonthCashflow, getEndDateOfMonth } from './format.ts';

function safeSheetName(name: string, used: Set<string>): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, '').trim().slice(0, 28) || 'Sheet';
  let candidate = cleaned;
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` ${counter}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export async function exportWorkbookXlsx(params: {
  data: DatasetSnapshot;
  scopeEntityId: string | 'all';
  periodMonth: string; // 'YYYY-MM' or 'all'
}): Promise<{ fileName: string; shared: boolean }> {
  const { data, scopeEntityId, periodMonth } = params;
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  const entities = data.entities.filter(
    (e) => !e.is_deleted && (scopeEntityId === 'all' || e.id === scopeEntityId)
  );

  const accountMap = new Map(data.accounts.map((a) => [a.id, a]));
  const catMap = new Map(data.categories.map((c) => [c.id, c]));
  const empMap = new Map(data.employees.map((e) => [e.id, e]));
  const entMap = new Map(data.entities.map((e) => [e.id, e]));

  const endDate = periodMonth === 'all' ? undefined : getEndDateOfMonth(periodMonth);

  // 1. Executive Summary sheet
  const summaryRows: Array<Record<string, string | number>> = entities.map((entity) => {
    const flow =
      periodMonth === 'all'
        ? data.transactions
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
        : computeMonthCashflow(data, entity.id, periodMonth);

    const closingBal = data.accounts
      .filter((a) => !a.is_deleted && a.entity_id === entity.id)
      .reduce((sum, a) => sum + computeAccountBalance(a, data, endDate), 0);

    return {
      Entity: entity.name,
      Type: entity.type === 'business' ? 'Business' : 'Personal',
      Currency: entity.currency,
      Period: periodMonth === 'all' ? 'All Dates' : periodMonth,
      Income: Math.round(flow.income * 100) / 100,
      Expense: Math.round(flow.expense * 100) / 100,
      'Net Cash Flow': Math.round((flow.income - flow.expense) * 100) / 100,
      'Ending Balance': Math.round(closingBal * 100) / 100,
      Entries: flow.count,
    };
  });

  if (summaryRows.length > 1) {
    summaryRows.push({
      Entity: 'TOTAL (All Entities)',
      Type: 'Combined',
      Currency: 'USD',
      Period: periodMonth === 'all' ? 'All Dates' : periodMonth,
      Income: summaryRows.reduce((s, r) => s + Number(r.Income), 0),
      Expense: summaryRows.reduce((s, r) => s + Number(r.Expense), 0),
      'Net Cash Flow': summaryRows.reduce((s, r) => s + Number(r['Net Cash Flow']), 0),
      'Ending Balance': summaryRows.reduce((s, r) => s + Number(r['Ending Balance']), 0),
      Entries: summaryRows.reduce((s, r) => s + Number(r.Entries), 0),
    });
  }

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 24 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 15 },
    { wch: 16 },
    { wch: 9 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, safeSheetName('Summary', usedNames));

  // 2. One sheet per entity
  for (const entity of entities) {
    const txs = data.transactions
      .filter(
        (t) =>
          !t.is_deleted &&
          t.entity_id === entity.id &&
          (periodMonth === 'all' || t.occurred_on.startsWith(periodMonth))
      )
      .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));

    const trs = data.transfers
      .filter(
        (t) =>
          !t.is_deleted &&
          t.entity_id === entity.id &&
          (periodMonth === 'all' || t.occurred_on.startsWith(periodMonth))
      )
      .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));

    const rows: Array<Record<string, string | number>> = [
      ...txs.map((t) => ({
        Date: t.occurred_on,
        Type: t.direction === 'in' ? 'Income' : 'Expense',
        Account: accountMap.get(t.account_id)?.name ?? 'Account',
        Category: catMap.get(t.category_id)?.name ?? 'Uncategorized',
        'Sub-category': t.subcategory_id ? (catMap.get(t.subcategory_id)?.name ?? '') : '',
        Employee: t.employee_id ? (empMap.get(t.employee_id)?.name ?? '') : '',
        Amount: t.direction === 'in' ? t.amount : -t.amount,
        Note: t.note,
      })),
      ...trs.map((tr) => ({
        Date: tr.occurred_on,
        Type: 'Transfer',
        Account: `${accountMap.get(tr.from_account_id)?.name ?? 'From'} → ${accountMap.get(tr.to_account_id)?.name ?? 'To'}`,
        Category: 'Internal Transfer',
        'Sub-category': '',
        Employee: '',
        Amount: tr.amount,
        Note: tr.note,
      })),
    ];

    if (rows.length === 0) {
      rows.push({
        Date: periodMonth === 'all' ? '' : `${periodMonth}-01`,
        Type: 'No entries',
        Account: '',
        Category: '',
        'Sub-category': '',
        Employee: '',
        Amount: 0,
        Note: 'No recorded transactions for this period.',
      });
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 11 },
      { wch: 24 },
      { wch: 18 },
      { wch: 16 },
      { wch: 18 },
      { wch: 13 },
      { wch: 32 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName(entity.name, usedNames));
  }

  // 3. Payroll sheet
  const payments = data.payroll_payments
    .filter(
      (p) =>
        !p.is_deleted &&
        (scopeEntityId === 'all' || p.entity_id === scopeEntityId) &&
        (periodMonth === 'all' || p.paid_on.startsWith(periodMonth))
    )
    .sort((a, b) => b.paid_on.localeCompare(a.paid_on));

  const payrollRows = payments.map((p) => ({
    Date: p.paid_on,
    Entity: entMap.get(p.entity_id)?.name ?? '',
    Employee: empMap.get(p.employee_id)?.name ?? 'Employee',
    Role: empMap.get(p.employee_id)?.role ?? '',
    Account: accountMap.get(p.account_id)?.name ?? '',
    Amount: p.amount,
    Note: p.note,
  }));

  if (payrollRows.length === 0) {
    payrollRows.push({
      Date: '',
      Entity: '',
      Employee: 'No payroll payments in selected period',
      Role: '',
      Account: '',
      Amount: 0,
      Note: '',
    });
  }

  const wsPayroll = XLSX.utils.json_to_sheet(payrollRows);
  wsPayroll['!cols'] = [
    { wch: 12 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 20 },
    { wch: 13 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPayroll, safeSheetName('Payroll', usedNames));

  // 4. Month Closes sheet
  const closes = data.month_closes
    .filter((mc) => !mc.is_deleted && (scopeEntityId === 'all' || mc.entity_id === scopeEntityId))
    .sort((a, b) => b.period_month.localeCompare(a.period_month))
    .map((mc) => ({
      Entity: entMap.get(mc.entity_id)?.name ?? '',
      Period: mc.period_month,
      Status: mc.status === 'closed' ? 'Closed (Locked)' : 'Reopened',
      'Computed Closing': mc.computed_closing_balance,
      'Confirmed Closing': mc.confirmed_closing_balance,
      Adjustment: mc.adjustment_amount,
      Note: mc.note,
      'Reopen Reason': mc.reopen_reason ?? '',
    }));

  if (closes.length > 0) {
    const wsCloses = XLSX.utils.json_to_sheet(closes);
    wsCloses['!cols'] = [
      { wch: 20 },
      { wch: 10 },
      { wch: 16 },
      { wch: 17 },
      { wch: 17 },
      { wch: 12 },
      { wch: 28 },
      { wch: 28 },
    ];
    XLSX.utils.book_append_sheet(wb, wsCloses, safeSheetName('Month Closes', usedNames));
  }

  const scopeSlug =
    scopeEntityId === 'all'
      ? 'all-entities'
      : (entMap.get(scopeEntityId)?.name ?? 'entity')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-');
  const fileName = `foliobooks-${scopeSlug}-${periodMonth}.xlsx`;

  const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbOut], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  // Attempt OS share sheet on supported mobile browsers
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    const file = new File([blob], fileName, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `FolioBooks Report — ${periodMonth}`,
        });
        return { fileName, shared: true };
      } catch {
        // User canceled share or unavailable — fall through to download
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { fileName, shared: false };
}
