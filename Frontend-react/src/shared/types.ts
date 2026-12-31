export type SyncTableName =
  | 'entities'
  | 'entity_members'
  | 'accounts'
  | 'categories'
  | 'employees'
  | 'transactions'
  | 'transfers'
  | 'payroll_runs'
  | 'payroll_payments'
  | 'month_closes';

export const SYNC_TABLES: SyncTableName[] = [
  'entities',
  'entity_members',
  'accounts',
  'categories',
  'employees',
  'transactions',
  'transfers',
  'payroll_runs',
  'payroll_payments',
  'month_closes',
];

export interface BaseRecord {
  id: string;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export type EntityType = 'business' | 'personal';

export interface EntityRecord extends BaseRecord {
  name: string;
  type: EntityType;
  currency: string;
  fiscal_start_day: number;
  color_accent: string;
  description: string;
}

export type MemberRole = 'owner' | 'accountant' | 'viewer';

export interface EntityMemberRecord extends BaseRecord {
  entity_id: string;
  user_id: string | null;
  email: string;
  name: string;
  role: MemberRole;
  status: 'active' | 'invited';
}

export type AccountType = 'bank' | 'cash' | 'card' | 'wallet';

export interface AccountRecord extends BaseRecord {
  entity_id: string;
  name: string;
  type: AccountType;
  opening_balance: number;
  currency: string;
  last_four: string;
}

export type CategoryDirection = 'in' | 'out' | 'both';

export interface CategoryRecord extends BaseRecord {
  entity_id: string;
  name: string;
  parent_id: string | null;
  direction: CategoryDirection;
  is_payroll: boolean;
}

export type PaySchedule = 'monthly' | 'biweekly' | 'weekly' | 'hourly';

export interface EmployeeRecord extends BaseRecord {
  entity_id: string;
  name: string;
  role: string;
  pay_schedule: PaySchedule;
  base_rate: number;
  default_account_id: string | null;
  is_active: boolean;
}

export type EntryDirection = 'in' | 'out';

export interface TransactionRecord extends BaseRecord {
  entity_id: string;
  account_id: string;
  category_id: string;
  subcategory_id: string | null;
  employee_id: string | null;
  direction: EntryDirection;
  amount: number;
  occurred_on: string; // YYYY-MM-DD
  note: string;
  month_close_id: string | null;
}

export interface TransferRecord extends BaseRecord {
  entity_id: string;
  from_account_id: string;
  to_account_id: string;
  amount: number;
  occurred_on: string; // YYYY-MM-DD
  note: string;
}

export type PayrollRunStatus = 'draft' | 'paid';

export interface PayrollRunRecord extends BaseRecord {
  entity_id: string;
  period_month: string; // YYYY-MM
  status: PayrollRunStatus;
  total_amount: number;
  paid_at: string | null;
  note: string;
}

export interface PayrollPaymentRecord extends BaseRecord {
  entity_id: string;
  payroll_run_id: string | null;
  employee_id: string;
  account_id: string;
  transaction_id: string;
  amount: number;
  paid_on: string; // YYYY-MM-DD
  note: string;
}

export type MonthCloseStatus = 'closed' | 'reopened';

export interface MonthCloseRecord extends BaseRecord {
  entity_id: string;
  period_month: string; // YYYY-MM
  computed_closing_balance: number;
  confirmed_closing_balance: number;
  adjustment_amount: number;
  status: MonthCloseStatus;
  closed_at: string;
  note: string;
  reopen_reason: string | null;
  reopened_at: string | null;
}

export type TableRecordMap = {
  entities: EntityRecord;
  entity_members: EntityMemberRecord;
  accounts: AccountRecord;
  categories: CategoryRecord;
  employees: EmployeeRecord;
  transactions: TransactionRecord;
  transfers: TransferRecord;
  payroll_runs: PayrollRunRecord;
  payroll_payments: PayrollPaymentRecord;
  month_closes: MonthCloseRecord;
};

export type AnySyncedRecord = TableRecordMap[SyncTableName];

export type DatasetSnapshot = {
  [K in SyncTableName]: TableRecordMap[K][];
};

export type SyncOperation = 'upsert' | 'delete';

export interface SyncOp {
  entity: SyncTableName;
  uuid: string;
  op: SyncOperation;
  data?: Record<string, unknown>;
  updated_at: string;
}

export interface PendingOp extends SyncOp {
  id: string;
}

export interface RejectedOpResult {
  uuid: string;
  reason: string;
}

export interface SyncRequestBody {
  cursor: string | null;
  ops: SyncOp[];
}

export interface SyncResponseBody {
  new_cursor: string;
  changes: Partial<Record<SyncTableName, unknown[]>>;
  rejected: RejectedOpResult[];
}

export interface AuthUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

export interface AuthSessionResponse {
  token: string;
  device_id: number;
  user: AuthUser;
}

export type AppScreen =
  | 'quick-entry'
  | 'dashboard'
  | 'ledger'
  | 'payroll'
  | 'month-close'
  | 'reports'
  | 'settings';

export interface QuickEntryPrefill {
  entityId?: string;
  direction?: EntryDirection;
  amount?: string;
  accountId?: string;
  categoryId?: string;
  note?: string;
  source?: string;
}
