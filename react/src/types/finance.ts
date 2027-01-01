export type EntityType = 'personal' | 'business';
export type AccountType = 'bank' | 'wallet' | 'cash' | 'card';
export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer_in' | 'transfer_out';
export type TabKey = 'home' | 'history' | 'accounts' | 'settings';
export type SheetMode = 'income' | 'expense' | 'transfer';
export type ThemeMode = 'light' | 'dark';

export interface Entity {
  id: number;
  name: string;
  slug: string;
  type: EntityType;
  currency: 'NPR';
  is_active: boolean;
}

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  owner_entity_id: number;
  opening_balance: number;
}

export interface Category {
  id: number;
  entity_id: number | null;
  name: string;
  type: CategoryType;
}

export interface Transaction {
  id: number;
  account_id: number;
  entity_id: number;
  category_id: number | null;
  type: TransactionType;
  amount: number;
  transfer_group_id: string | null;
  transaction_date: string;
  description: string;
}

export interface FinanceState {
  entities: Entity[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  theme: ThemeMode;
  privacyMode: boolean;
}

export interface AccountBalanceSummary {
  account: Account;
  ownerEntity: Entity | undefined;
  balance: number;
  totalIn: number;
  totalOut: number;
  foreignHeldNet: number;
  transactionCount: number;
}

export interface EntitySummary {
  entity: Entity;
  netBalance: number;
  openingCapital: number;
  totalEquity: number;
  totalIncome: number;
  totalExpense: number;
  netOwedToEntity: number;
  accountCount: number;
}

export interface SettlementContribution {
  transactionId: number;
  date: string;
  description: string;
  accountName: string;
  accountOwnerId: number;
  txEntityId: number;
  type: TransactionType;
  amount: number;
  impactOnPair: number;
}

export interface SettlementEntry {
  holderEntityId: number;
  beneficiaryEntityId: number;
  holderEntity: Entity;
  beneficiaryEntity: Entity;
  amount: number;
  contributions: SettlementContribution[];
}

export interface TransferInput {
  fromAccountId: number;
  fromEntityId: number;
  toAccountId: number;
  toEntityId: number;
  amount: number;
  transactionDate: string;
  description: string;
}

export interface SheetPrefill {
  mode: SheetMode;
  fromAccountId?: number;
  fromEntityId?: number;
  toAccountId?: number;
  toEntityId?: number;
  amount?: number;
  description?: string;
}
