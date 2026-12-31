import type {
  AccountRecord,
  DatasetSnapshot,
  EntityRecord,
  MonthCloseRecord,
} from '../shared/types.ts';

export function formatMoney(amount: number, currency = 'USD', signed = false): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  if (amount < 0) return `-${formatted}`;
  if (signed && amount > 0) return `+${formatted}`;
  return formatted;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayIsoDate().slice(0, 7);
}

export function previousMonthKey(): string {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function computeAccountBalance(
  account: AccountRecord,
  data: DatasetSnapshot,
  upToDate?: string
): number {
  let bal = Number(account.opening_balance) || 0;

  for (const tx of data.transactions) {
    if (tx.is_deleted || tx.account_id !== account.id) continue;
    if (upToDate && tx.occurred_on > upToDate) continue;
    bal += tx.direction === 'in' ? tx.amount : -tx.amount;
  }

  for (const tr of data.transfers) {
    if (tr.is_deleted) continue;
    if (upToDate && tr.occurred_on > upToDate) continue;
    if (tr.from_account_id === account.id) bal -= tr.amount;
    if (tr.to_account_id === account.id) bal += tr.amount;
  }

  return Math.round(bal * 100) / 100;
}

export function computeEntityTotalBalance(
  entityId: string,
  data: DatasetSnapshot,
  upToDate?: string
): number {
  const accs = data.accounts.filter((a) => !a.is_deleted && a.entity_id === entityId);
  const sum = accs.reduce((acc, a) => acc + computeAccountBalance(a, data, upToDate), 0);
  return Math.round(sum * 100) / 100;
}

export function computeMonthCashflow(
  data: DatasetSnapshot,
  entityId: string | 'all',
  monthKey: string
): { income: number; expense: number; net: number; count: number } {
  let income = 0;
  let expense = 0;
  let count = 0;

  for (const tx of data.transactions) {
    if (tx.is_deleted) continue;
    if (entityId !== 'all' && tx.entity_id !== entityId) continue;
    if (!tx.occurred_on.startsWith(monthKey)) continue;
    if (tx.direction === 'in') income += tx.amount;
    else expense += tx.amount;
    count += 1;
  }

  return {
    income: Math.round(income * 100) / 100,
    expense: Math.round(expense * 100) / 100,
    net: Math.round((income - expense) * 100) / 100,
    count,
  };
}

export function getEndDateOfMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export function getUnclosedPreviousMonths(
  entities: EntityRecord[],
  monthCloses: MonthCloseRecord[],
  targetMonth = previousMonthKey()
): EntityRecord[] {
  return entities.filter((entity) => {
    if (entity.is_deleted) return false;
    const closed = monthCloses.find(
      (mc) => !mc.is_deleted && mc.entity_id === entity.id && mc.period_month === targetMonth && mc.status === 'closed'
    );
    return !closed;
  });
}

export function isRecordPending(opTable: string, recordId: string, outbox: Array<{ table_name: string; record_id: string; status: string }>): 'pending' | 'rejected' | null {
  const matching = outbox.filter((o) => o.table_name === opTable && o.record_id === recordId);
  if (matching.some((o) => o.status === 'rejected')) return 'rejected';
  if (matching.some((o) => o.status === 'pending' || o.status === 'syncing')) return 'pending';
  return null;
}

export function getAvailableMonths(data: DatasetSnapshot): string[] {
  const set = new Set<string>();
  set.add(currentMonthKey());
  set.add(previousMonthKey());
  for (const tx of data.transactions) {
    if (!tx.is_deleted && tx.occurred_on.length >= 7) {
      set.add(tx.occurred_on.slice(0, 7));
    }
  }
  for (const mc of data.month_closes) {
    if (!mc.is_deleted) {
      set.add(mc.period_month);
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
