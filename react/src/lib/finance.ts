import {
  Account,
  AccountBalanceSummary,
  Category,
  CategoryType,
  Entity,
  EntitySummary,
  SettlementContribution,
  SettlementEntry,
  Transaction,
} from '../types/finance';

const nprFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatNPR(
  amount: number,
  options: { privacy?: boolean; showSign?: boolean; compact?: boolean } = {}
): string {
  const { privacy = false, showSign = false, compact = false } = options;
  if (privacy) {
    return 'NPR •••••';
  }
  const absVal = Math.abs(amount);
  const rounded = Math.round(absVal * 100) / 100;
  let formatted = nprFormatter.format(rounded);

  if (compact && absVal >= 100000) {
    const lakhs = absVal / 100000;
    formatted = `${lakhs >= 10 ? lakhs.toFixed(1) : lakhs.toFixed(2)}L`;
  }

  const sign = showSign
    ? amount > 0
      ? '+'
      : amount < 0
        ? '-'
        : ''
    : amount < 0
      ? '-'
      : '';

  return `${sign}NPR ${formatted}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(isoDate: string): string {
  const today = getTodayISO();
  if (isoDate === today) return 'Today';

  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;

  const todayDate = new Date(`${today}T00:00:00`);
  const diffDays = Math.round((todayDate.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return 'Yesterday';

  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: parsed.getFullYear() !== todayDate.getFullYear() ? 'numeric' : undefined,
  });
}

export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
  entities: Entity[]
): AccountBalanceSummary[] {
  const entityMap = new Map(entities.map((e) => [e.id, e]));

  return accounts.map((account) => {
    let totalIn = 0;
    let totalOut = 0;
    let foreignHeldNet = 0;
    let transactionCount = 0;

    for (const tx of transactions) {
      if (tx.account_id !== account.id) continue;
      transactionCount += 1;

      const isInflow = tx.type === 'income' || tx.type === 'transfer_in';
      if (isInflow) {
        totalIn += tx.amount;
      } else {
        totalOut += tx.amount;
      }

      if (tx.entity_id !== account.owner_entity_id) {
        foreignHeldNet += isInflow ? tx.amount : -tx.amount;
      }
    }

    return {
      account,
      ownerEntity: entityMap.get(account.owner_entity_id),
      balance: account.opening_balance + totalIn - totalOut,
      totalIn,
      totalOut,
      foreignHeldNet,
      transactionCount,
    };
  });
}

export function computeSettlementMatrix(
  entities: Entity[],
  accounts: Account[],
  transactions: Transaction[]
): SettlementEntry[] {
  const entityMap = new Map(entities.map((e) => [e.id, e]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));

  // Canonical pair key: "lowId-highId"
  // signedNet > 0 means lowId is holding funds belonging to highId (lowId owes highId)
  // signedNet < 0 means highId is holding funds belonging to lowId (highId owes lowId)
  const pairs = new Map<
    string,
    {
      lowId: number;
      highId: number;
      signedNet: number;
      contributions: SettlementContribution[];
    }
  >();

  for (const tx of transactions) {
    const account = accountMap.get(tx.account_id);
    if (!account) continue;

    const ownerId = account.owner_entity_id;
    const entityId = tx.entity_id;
    if (ownerId === entityId) continue;

    const lowId = Math.min(ownerId, entityId);
    const highId = Math.max(ownerId, entityId);
    const key = `${lowId}-${highId}`;

    if (!pairs.has(key)) {
      pairs.set(key, { lowId, highId, signedNet: 0, contributions: [] });
    }

    const pair = pairs.get(key)!;
    const isInflow = tx.type === 'income' || tx.type === 'transfer_in';
    // Inflow of entityId into ownerId means ownerId holds +amount belonging to entityId
    const ownerHoldsForEntity = isInflow ? tx.amount : -tx.amount;
    const impactOnLowHoldsHigh = ownerId === lowId ? ownerHoldsForEntity : -ownerHoldsForEntity;

    pair.signedNet += impactOnLowHoldsHigh;
    pair.contributions.push({
      transactionId: tx.id,
      date: tx.transaction_date,
      description: tx.description,
      accountName: account.name,
      accountOwnerId: ownerId,
      txEntityId: entityId,
      type: tx.type,
      amount: tx.amount,
      impactOnPair: impactOnLowHoldsHigh,
    });
  }

  const results: SettlementEntry[] = [];

  for (const pair of pairs.values()) {
    const rounded = Math.round(pair.signedNet * 100) / 100;
    if (rounded === 0) continue;

    const holderEntityId = rounded > 0 ? pair.lowId : pair.highId;
    const beneficiaryEntityId = rounded > 0 ? pair.highId : pair.lowId;
    const holderEntity = entityMap.get(holderEntityId);
    const beneficiaryEntity = entityMap.get(beneficiaryEntityId);
    if (!holderEntity || !beneficiaryEntity) continue;

    const normalizedContributions = [...pair.contributions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.transactionId - a.transactionId)
      .map((c) => ({
        ...c,
        // Positive = increases what holder owes beneficiary
        impactOnPair: rounded > 0 ? c.impactOnPair : -c.impactOnPair,
      }));

    results.push({
      holderEntityId,
      beneficiaryEntityId,
      holderEntity,
      beneficiaryEntity,
      amount: Math.abs(rounded),
      contributions: normalizedContributions,
    });
  }

  return results.sort((a, b) => b.amount - a.amount);
}

export function computeEntitySummaries(
  entities: Entity[],
  accounts: Account[],
  transactions: Transaction[],
  settlements: SettlementEntry[]
): EntitySummary[] {
  return entities.map((entity) => {
    let totalIn = 0;
    let totalOut = 0;
    let totalIncome = 0;
    let totalExpense = 0;

    for (const tx of transactions) {
      if (tx.entity_id !== entity.id) continue;
      if (tx.type === 'income') {
        totalIn += tx.amount;
        totalIncome += tx.amount;
      } else if (tx.type === 'transfer_in') {
        totalIn += tx.amount;
      } else if (tx.type === 'expense') {
        totalOut += tx.amount;
        totalExpense += tx.amount;
      } else if (tx.type === 'transfer_out') {
        totalOut += tx.amount;
      }
    }

    const ownedAccounts = accounts.filter((a) => a.owner_entity_id === entity.id);
    const openingCapital = ownedAccounts.reduce((sum, a) => sum + a.opening_balance, 0);
    const netBalance = totalIn - totalOut;

    // Positive = others owe this entity; Negative = this entity owes others
    let netOwedToEntity = 0;
    for (const s of settlements) {
      if (s.beneficiaryEntityId === entity.id) {
        netOwedToEntity += s.amount;
      } else if (s.holderEntityId === entity.id) {
        netOwedToEntity -= s.amount;
      }
    }

    return {
      entity,
      netBalance,
      openingCapital,
      totalEquity: openingCapital + netBalance,
      totalIncome,
      totalExpense,
      netOwedToEntity,
      accountCount: ownedAccounts.length,
    };
  });
}

export function getFilteredCategories(
  categories: Category[],
  entityId: number,
  type: CategoryType
): Category[] {
  return categories.filter(
    (cat) => cat.type === type && (cat.entity_id === null || cat.entity_id === entityId)
  );
}

const ENTITY_COLOR_PALETTE = [
  {
    bg: 'bg-teal-50 dark:bg-teal-950/60',
    text: 'text-teal-700 dark:text-teal-300',
    border: 'border-teal-200/80 dark:border-teal-800/70',
    dot: 'bg-teal-600 dark:bg-teal-400',
    cardAccent: 'from-teal-700 to-emerald-800',
  },
  {
    bg: 'bg-indigo-50 dark:bg-indigo-950/60',
    text: 'text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-200/80 dark:border-indigo-800/70',
    dot: 'bg-indigo-600 dark:bg-indigo-400',
    cardAccent: 'from-indigo-700 to-slate-800',
  },
  {
    bg: 'bg-amber-50 dark:bg-amber-950/50',
    text: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-200/80 dark:border-amber-800/70',
    dot: 'bg-amber-600 dark:bg-amber-400',
    cardAccent: 'from-amber-700 to-orange-800',
  },
  {
    bg: 'bg-sky-50 dark:bg-sky-950/60',
    text: 'text-sky-700 dark:text-sky-300',
    border: 'border-sky-200/80 dark:border-sky-800/70',
    dot: 'bg-sky-600 dark:bg-sky-400',
    cardAccent: 'from-sky-700 to-blue-800',
  },
  {
    bg: 'bg-rose-50 dark:bg-rose-950/60',
    text: 'text-rose-700 dark:text-rose-300',
    border: 'border-rose-200/80 dark:border-rose-800/70',
    dot: 'bg-rose-600 dark:bg-rose-400',
    cardAccent: 'from-rose-700 to-pink-800',
  },
];

export function getEntityTone(entityId: number) {
  const index = Math.abs(entityId - 1) % ENTITY_COLOR_PALETTE.length;
  return ENTITY_COLOR_PALETTE[index];
}
