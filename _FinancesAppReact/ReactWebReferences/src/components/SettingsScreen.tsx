import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Check,
  Code2,
  Copy,
  LogOut,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuthSync } from '../context/AuthSyncContext.tsx';
import { generateId, localDb } from '../db/localDb.ts';
import { useLocalDb } from '../hooks/useLocalDb.ts';
import { formatMoney, todayIsoDate } from '../lib/format.ts';
import type {
  AccountType,
  CategoryDirection,
  EntryDirection,
  MemberRole,
  PaySchedule,
  QuickEntryPrefill,
} from '../shared/types.ts';

interface SettingsScreenProps {
  onOpenQuickEntryPrefill: (prefill: QuickEntryPrefill) => void;
  onOpenAuthFlow?: () => void;
}

type SettingsTab = 'entities' | 'accounts' | 'categories' | 'employees' | 'widgets' | 'rn-spec';

const RN_SPEC_SNIPPETS = {
  schema: `// src/db/schema.ts (WatermelonDB v0.27+)
import { appSchema, tableSchema } from '@nozbe/watermelondb';

export const schema = appSchema({
  version: 1,
  tables: [
    tableSchema({ name: 'entities', columns: [
      { name: 'name', type: 'string' },
      { name: 'type', type: 'string' }, // business | personal
      { name: 'currency', type: 'string' },
      { name: 'is_deleted', type: 'boolean' },
      { name: 'updated_at', type: 'string' },
      { name: 'updated_by_device_id', type: 'string' },
    ]}),
    tableSchema({ name: 'transactions', columns: [
      { name: 'entity_id', type: 'string', isIndexed: true },
      { name: 'account_id', type: 'string', isIndexed: true },
      { name: 'category_id', type: 'string', isIndexed: true },
      { name: 'subcategory_id', type: 'string', isOptional: true },
      { name: 'employee_id', type: 'string', isOptional: true },
      { name: 'direction', type: 'string' }, // in | out
      { name: 'amount', type: 'number' },
      { name: 'occurred_on', type: 'string', isIndexed: true },
      { name: 'note', type: 'string' },
      { name: 'is_deleted', type: 'boolean' },
      { name: 'updated_at', type: 'string' },
      { name: 'updated_by_device_id', type: 'string' },
    ]}),
    tableSchema({ name: 'outbox_ops', columns: [
      { name: 'table_name', type: 'string' },
      { name: 'record_id', type: 'string' },
      { name: 'operation', type: 'string' }, // upsert | delete
      { name: 'payload_json', type: 'string' },
      { name: 'status', type: 'string' }, // pending | rejected
      { name: 'error_reason', type: 'string', isOptional: true },
    ]}),
  ],
});`,
  sync: `// src/sync/syncEngine.ts (TanStack Query + NetInfo + Keychain)
import * as Keychain from 'react-native-keychain';

export async function runSync(db: Database, cursor: string | null) {
  const creds = await Keychain.getGenericPassword({ service: 'sanctum' });
  if (!creds) throw new Error('UNAUTHENTICATED');

  const pendingOps = await db.get('outbox_ops')
    .query(Q.where('status', 'pending')).fetch();

  const res = await fetch(\`\${API_URL}/sync\`, {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${creds.password}\`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      cursor, // null triggers full server restore on reinstall
      device_id: await getOrCreateDeviceId(),
      ops: pendingOps.map(serializeOp),
    }),
  });

  const { cursor: nextCursor, changes, accepted_op_ids, rejected } = await res.json();
  await applyChangesLocally(db, changes, accepted_op_ids, rejected, nextCursor);
}`,
  widgets: `// Android: react-native-android-widget (Jetpack Glance)
// Writes directly to the shared SQLite file + enqueues outbox_ops row:
//   app/src/main/java/com/foliobooks/QuickEntryWidget.kt
//
// iOS: WidgetKit + App Group + App Intents
//   ios/FolioBooksWidget/QuickEntryWidget.swift
//   Deep-link URL: foliobooks://quick-entry?entity=<id>&dir=out&amount=50
//   Main app reads App Group snapshot JSON written on every local write.`,
};

export function SettingsScreen({ onOpenQuickEntryPrefill }: SettingsScreenProps) {
  const db = useLocalDb();
  const {
    user,
    token,
    logout,
    simulateOffline,
    setSimulateOffline,
    triggerSync,
    simulateConflictOnServer,
    isSyncing,
    showToast,
  } = useAuthSync();

  const [tab, setTab] = useState<SettingsTab>('entities');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const entities = useMemo(() => db.data.entities.filter((e) => !e.is_deleted), [db.data.entities]);
  const activeEntityId = db.activeEntityId !== 'all' ? db.activeEntityId : entities[0]?.id ?? '';
  const activeEntity = entities.find((e) => e.id === activeEntityId);

  // Add Entity form
  const [entName, setEntName] = useState('');
  const [entType, setEntType] = useState<'business' | 'personal'>('business');
  const [entCurrency, setEntCurrency] = useState('USD');
  const [entColor, setEntColor] = useState('#0F624D');

  // Invite Member form
  const [memName, setMemName] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memRole, setMemRole] = useState<MemberRole>('accountant');

  // Add Account form
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accOpening, setAccOpening] = useState('0');
  const [accLastFour, setAccLastFour] = useState('');

  // Add Category form
  const [catName, setCatName] = useState('');
  const [catDir, setCatDir] = useState<CategoryDirection>('out');
  const [catParent, setCatParent] = useState('');
  const [catIsPayroll, setCatIsPayroll] = useState(false);

  // Add Employee form
  const [empName, setEmpName] = useState('');
  const [empRole, setEmpRole] = useState('');
  const [empSchedule, setEmpSchedule] = useState<PaySchedule>('monthly');
  const [empRate, setEmpRate] = useState('');

  // Android Widget Simulator state
  const [widgetEntityId, setWidgetEntityId] = useState(activeEntityId);
  const [widgetDir, setWidgetDir] = useState<EntryDirection>('out');
  const [widgetAmount, setWidgetAmount] = useState('45.00');
  const [widgetNote, setWidgetNote] = useState('Quick widget entry');

  const handleAddEntity = async (e: FormEvent) => {
    e.preventDefault();
    if (!entName.trim()) return;
    const id = generateId();
    await localDb.writeRecord('entities', {
      id,
      name: entName.trim(),
      type: entType,
      currency: entCurrency,
      fiscal_start_day: 1,
      color_accent: entColor,
      description: entType === 'business' ? 'Business book' : 'Personal book',
    });
    // Create default starter account so entity is immediately usable
    await localDb.writeRecord('accounts', {
      id: generateId(),
      entity_id: id,
      name: entType === 'business' ? 'Main Checking' : 'Personal Checking',
      type: 'bank',
      opening_balance: 0,
      currency: entCurrency,
      last_four: '',
    });
    await localDb.writeRecord('categories', {
      id: generateId(),
      entity_id: id,
      name: entType === 'business' ? 'Sales' : 'Income',
      parent_id: null,
      direction: 'in',
      is_payroll: false,
    });
    await localDb.writeRecord('categories', {
      id: generateId(),
      entity_id: id,
      name: 'General Expense',
      parent_id: null,
      direction: 'out',
      is_payroll: false,
    });
    await localDb.setActiveEntity(id);
    setEntName('');
    showToast(`Created "${entName.trim()}" book locally.`);
  };

  const handleInviteMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeEntityId || !memEmail.trim()) return;
    await localDb.writeRecord('entity_members', {
      id: generateId(),
      entity_id: activeEntityId,
      user_id: null,
      email: memEmail.trim().toLowerCase(),
      name: memName.trim() || memEmail.split('@')[0],
      role: memRole,
      status: 'invited',
    });
    setMemName('');
    setMemEmail('');
    showToast('Member invite queued for sync.');
  };

  const handleAddAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeEntityId || !accName.trim()) return;
    await localDb.writeRecord('accounts', {
      id: generateId(),
      entity_id: activeEntityId,
      name: accName.trim(),
      type: accType,
      opening_balance: Number(accOpening) || 0,
      currency: activeEntity?.currency ?? 'USD',
      last_four: accLastFour.slice(-4),
    });
    setAccName('');
    setAccOpening('0');
    setAccLastFour('');
    showToast('Account added locally.');
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeEntityId || !catName.trim()) return;
    await localDb.writeRecord('categories', {
      id: generateId(),
      entity_id: activeEntityId,
      name: catName.trim(),
      parent_id: catParent || null,
      direction: catDir,
      is_payroll: catIsPayroll,
    });
    setCatName('');
    setCatParent('');
    setCatIsPayroll(false);
    showToast('Category added locally.');
  };

  const handleAddEmployee = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeEntityId || !empName.trim()) return;
    const defaultAcc = db.data.accounts.find((a) => !a.is_deleted && a.entity_id === activeEntityId);
    await localDb.writeRecord('employees', {
      id: generateId(),
      entity_id: activeEntityId,
      name: empName.trim(),
      role: empRole.trim() || 'Team Member',
      pay_schedule: empSchedule,
      base_rate: Number(empRate) || 0,
      default_account_id: defaultAcc?.id ?? null,
      is_active: true,
    });
    setEmpName('');
    setEmpRole('');
    setEmpRate('');
    showToast('Employee added locally.');
  };

  const handleAndroidWidgetSave = async () => {
    const targetEnt = widgetEntityId || entities[0]?.id;
    const num = Number(widgetAmount);
    if (!targetEnt || !Number.isFinite(num) || num <= 0) {
      showToast('Enter a valid amount in the widget.');
      return;
    }
    const acc =
      db.data.accounts.find((a) => !a.is_deleted && a.entity_id === targetEnt) ||
      db.data.accounts.find((a) => !a.is_deleted);
    const cat =
      db.data.categories.find(
        (c) => !c.is_deleted && c.entity_id === targetEnt && (c.direction === widgetDir || c.direction === 'both')
      ) || db.data.categories.find((c) => !c.is_deleted && c.entity_id === targetEnt);
    if (!acc) return;

    await localDb.writeRecord('transactions', {
      id: generateId(),
      entity_id: targetEnt,
      account_id: acc.id,
      category_id: cat?.id ?? '',
      subcategory_id: null,
      employee_id: null,
      direction: widgetDir,
      amount: Math.round(num * 100) / 100,
      occurred_on: todayIsoDate(),
      note: widgetNote.trim() || 'Widget quick entry',
      month_close_id: null,
    });
    showToast(`Android widget wrote ${formatMoney(num)} to local DB & outbox.`);
  };

  const copyCode = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      showToast('Copy unavailable in this context.');
    }
  };

  const scopedAccounts = db.data.accounts.filter((a) => !a.is_deleted && a.entity_id === activeEntityId);
  const scopedCats = db.data.categories.filter((c) => !c.is_deleted && c.entity_id === activeEntityId);
  const scopedEmps = db.data.employees.filter((e) => !e.is_deleted && e.entity_id === activeEntityId);
  const scopedMembers = db.data.entity_members.filter((m) => !m.is_deleted && m.entity_id === activeEntityId);

  return (
    <div className="space-y-5">
      {/* Horizontal tab bar */}
      <div className="flex overflow-x-auto border-b border-line gap-1 pb-px">
        {(
          [
            { id: 'entities', label: 'Entities & Members' },
            { id: 'accounts', label: 'Accounts' },
            { id: 'categories', label: 'Categories' },
            { id: 'employees', label: 'Employees' },
            { id: 'widgets', label: 'Sync & Widgets' },
            { id: 'rn-spec', label: 'RN Blueprint' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[42px] whitespace-nowrap shrink-0 border-b-2 px-3.5 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'border-accent text-accent'
                : 'border-transparent text-ink-secondary hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ENTITIES & MEMBERS */}
      {tab === 'entities' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="rounded-xl border border-line bg-surface p-5">
              <h3 className="mb-3 text-sm font-semibold text-ink">Books & Entities ({entities.length})</h3>
              <div className="divide-y divide-line">
                {entities.map((ent) => (
                  <div key={ent.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: ent.color_accent }}
                      >
                        <Building2 className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <div className="text-sm font-medium text-ink">{ent.name}</div>
                        <div className="text-xs text-ink-muted">
                          {ent.type === 'business' ? 'Business' : 'Personal'} · {ent.currency}
                        </div>
                      </div>
                    </div>
                    {entities.length > 1 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await localDb.softDeleteRecord('entities', ent.id);
                          showToast(`Archived ${ent.name}.`);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-outflow-soft hover:text-outflow"
                        aria-label={`Archive ${ent.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleAddEntity} className="rounded-xl border border-line bg-surface p-5 space-y-3">
              <h3 className="text-sm font-semibold text-ink">Add Business or Personal Book</h3>
              <input
                type="text"
                required
                value={entName}
                onChange={(e) => setEntName(e.target.value)}
                placeholder="e.g. Oakridge Bakery"
                className="min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
              <div className="grid grid-cols-3 gap-2.5">
                <select
                  value={entType}
                  onChange={(e) => setEntType(e.target.value as 'business' | 'personal')}
                  className="min-h-[42px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
                >
                  <option value="business">Business</option>
                  <option value="personal">Personal</option>
                </select>
                <select
                  value={entCurrency}
                  onChange={(e) => setEntCurrency(e.target.value)}
                  className="min-h-[42px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="CAD">CAD</option>
                  <option value="NPR">NPR</option>
                </select>
                <select
                  value={entColor}
                  onChange={(e) => setEntColor(e.target.value)}
                  className="min-h-[42px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
                >
                  <option value="#0F624D">Forest</option>
                  <option value="#1D4ED8">Cobalt</option>
                  <option value="#475467">Slate</option>
                  <option value="#9A3412">Copper</option>
                </select>
              </div>
              <button
                type="submit"
                className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-accent text-xs font-semibold text-white hover:bg-accent-hover"
              >
                <Plus className="h-4 w-4" />
                Create Entity
              </button>
            </form>
          </div>

          {/* Members scoped to active entity */}
          <div className="space-y-5">
            <div className="rounded-xl border border-line bg-surface p-5">
              <h3 className="mb-1 text-sm font-semibold text-ink">
                Members · {activeEntity?.name}
              </h3>
              <p className="mb-3 text-xs text-ink-muted">Role-based access synced via entity_members.</p>
              <div className="divide-y divide-line">
                {scopedMembers.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <div className="font-medium text-ink">{m.name}</div>
                      <div className="text-ink-muted">{m.email} · {m.status}</div>
                    </div>
                    <span className="font-medium capitalize text-ink-secondary">{m.role}</span>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleInviteMember} className="rounded-xl border border-line bg-surface p-5 space-y-3">
              <h3 className="text-sm font-semibold text-ink">Invite Member</h3>
              <input
                type="text"
                value={memName}
                onChange={(e) => setMemName(e.target.value)}
                placeholder="Full name"
                className="min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
              <div className="grid grid-cols-3 gap-2.5">
                <input
                  type="email"
                  required
                  value={memEmail}
                  onChange={(e) => setMemEmail(e.target.value)}
                  placeholder="email@domain.com"
                  className="col-span-2 min-h-[42px] rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
                />
                <select
                  value={memRole}
                  onChange={(e) => setMemRole(e.target.value as MemberRole)}
                  className="min-h-[42px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
                >
                  <option value="owner">Owner</option>
                  <option value="accountant">Accountant</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
              <button
                type="submit"
                className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface text-xs font-semibold text-ink hover:bg-canvas"
              >
                <UserPlus className="h-4 w-4" />
                Queue Invite
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ACCOUNTS */}
      {tab === 'accounts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="mb-3 text-sm font-semibold text-ink">Accounts · {activeEntity?.name}</h3>
            <div className="divide-y divide-line">
              {scopedAccounts.map((acc) => (
                <div key={acc.id} className="flex items-center justify-between py-3 text-xs">
                  <div>
                    <div className="text-sm font-medium text-ink">{acc.name}</div>
                    <div className="text-ink-muted">
                      {acc.type} {acc.last_four ? `···· ${acc.last_four}` : ''} · Opening{' '}
                      <span className="font-mono tabular-nums">{formatMoney(acc.opening_balance, acc.currency)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void localDb.softDeleteRecord('accounts', acc.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-outflow-soft hover:text-outflow"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddAccount} className="rounded-xl border border-line bg-surface p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-ink">Add Account</h3>
            <input
              type="text"
              required
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="e.g. Savings Reserve"
              className="min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
            <div className="grid grid-cols-3 gap-2.5">
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountType)}
                className="min-h-[42px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
              >
                <option value="bank">Bank</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="wallet">Wallet</option>
              </select>
              <input
                type="number"
                step="0.01"
                value={accOpening}
                onChange={(e) => setAccOpening(e.target.value)}
                placeholder="Opening bal"
                className="min-h-[42px] rounded-lg border border-line bg-canvas px-2.5 font-mono text-xs tabular-nums text-ink"
              />
              <input
                type="text"
                maxLength={4}
                value={accLastFour}
                onChange={(e) => setAccLastFour(e.target.value)}
                placeholder="Last 4"
                className="min-h-[42px] rounded-lg border border-line bg-canvas px-2.5 font-mono text-xs text-ink"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] w-full rounded-lg bg-accent text-xs font-semibold text-white hover:bg-accent-hover"
            >
              Add Account
            </button>
          </form>
        </div>
      )}

      {/* CATEGORIES */}
      {tab === 'categories' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="mb-3 text-sm font-semibold text-ink">Categories · {activeEntity?.name}</h3>
            <div className="divide-y divide-line">
              {scopedCats.map((c) => {
                const parent = c.parent_id ? scopedCats.find((p) => p.id === c.parent_id) : null;
                return (
                  <div key={c.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <div className="font-medium text-ink">
                        {parent ? `${parent.name} / ` : ''}
                        {c.name}
                      </div>
                      <div className="text-ink-muted">
                        Direction: {c.direction}
                        {c.is_payroll ? ' · Shows employee picker' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void localDb.softDeleteRecord('categories', c.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-outflow-soft hover:text-outflow"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleAddCategory} className="rounded-xl border border-line bg-surface p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-ink">Add Category or Sub-category</h3>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category name"
              className="min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={catDir}
                onChange={(e) => setCatDir(e.target.value as CategoryDirection)}
                className="min-h-[42px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
              >
                <option value="out">Expense (out)</option>
                <option value="in">Income (in)</option>
                <option value="both">Both</option>
              </select>
              <select
                value={catParent}
                onChange={(e) => setCatParent(e.target.value)}
                className="min-h-[42px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
              >
                <option value="">Top-level category</option>
                {scopedCats
                  .filter((c) => !c.parent_id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      Sub of: {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={catIsPayroll}
                onChange={(e) => setCatIsPayroll(e.target.checked)}
                className="h-4 w-4 rounded border-line-strong accent-accent"
              />
              Mark as Payroll category (shows employee picker in Quick Entry)
            </label>
            <button
              type="submit"
              className="min-h-[42px] w-full rounded-lg bg-accent text-xs font-semibold text-white hover:bg-accent-hover"
            >
              Add Category
            </button>
          </form>
        </div>
      )}

      {/* EMPLOYEES */}
      {tab === 'employees' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="mb-3 text-sm font-semibold text-ink">Employees · {activeEntity?.name}</h3>
            {scopedEmps.length === 0 ? (
              <p className="text-xs text-ink-muted">No employees configured for this book.</p>
            ) : (
              <div className="divide-y divide-line">
                {scopedEmps.map((emp) => (
                  <div key={emp.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <div className="text-sm font-medium text-ink">{emp.name}</div>
                      <div className="text-ink-muted">
                        {emp.role} · {emp.pay_schedule} ·{' '}
                        <span className="font-mono tabular-nums">{formatMoney(emp.base_rate)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void localDb.softDeleteRecord('employees', emp.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-outflow-soft hover:text-outflow"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleAddEmployee} className="rounded-xl border border-line bg-surface p-5 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-ink">Add Employee</h3>
            <input
              type="text"
              required
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              placeholder="Employee full name"
              className="min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
            <input
              type="text"
              value={empRole}
              onChange={(e) => setEmpRole(e.target.value)}
              placeholder="Role (e.g. Store Lead)"
              className="min-h-[42px] w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={empSchedule}
                onChange={(e) => setEmpSchedule(e.target.value as PaySchedule)}
                className="min-h-[42px] rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
              >
                <option value="monthly">Monthly</option>
                <option value="biweekly">Biweekly</option>
                <option value="weekly">Weekly</option>
                <option value="hourly">Hourly</option>
              </select>
              <input
                type="number"
                step="0.01"
                required
                value={empRate}
                onChange={(e) => setEmpRate(e.target.value)}
                placeholder="Base rate"
                className="min-h-[42px] rounded-lg border border-line bg-canvas px-2.5 font-mono text-xs tabular-nums text-ink"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] w-full rounded-lg bg-accent text-xs font-semibold text-white hover:bg-accent-hover"
            >
              Add Employee
            </button>
          </form>
        </div>
      )}

      {/* SYNC & HOME SCREEN WIDGETS */}
      {tab === 'widgets' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Device & Sync controls */}
          <div className="space-y-4 rounded-xl border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold text-ink">Device Auth & Sync Engine</h3>
            <div className="space-y-2 text-xs text-ink-secondary">
              <div className="flex justify-between">
                <span>Account</span>
                <span className="font-medium text-ink">{user ? user.email : 'Local device only'}</span>
              </div>
              <div className="flex justify-between">
                <span>Device ID</span>
                <span className="font-mono text-ink">{db.deviceId}</span>
              </div>
              <div className="flex justify-between">
                <span>Sync Cursor</span>
                <span className="font-mono tabular-nums text-ink">{db.cursor ?? 'null (full restore pending)'}</span>
              </div>
              <div className="flex justify-between">
                <span>Outbox Queue</span>
                <span className="font-mono tabular-nums text-ink">{db.outbox.length} item(s)</span>
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-xs">
              <span className="font-medium text-ink">Simulate offline mode (test queuing)</span>
              <input
                type="checkbox"
                checked={simulateOffline}
                onChange={(e) => setSimulateOffline(e.target.checked)}
                className="h-4 w-4 rounded accent-accent"
              />
            </label>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={isSyncing || !token}
                onClick={async () => {
                  const res = await triggerSync({ forceFullRestore: true });
                  showToast(res.message);
                }}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-strong px-3 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Full Restore (cursor: null)
              </button>
              <button
                type="button"
                disabled={!token}
                onClick={() => void simulateConflictOnServer()}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-strong px-3 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50"
              >
                Simulate Remote Conflict
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-outflow/30 bg-outflow-soft px-3 text-xs font-medium text-outflow hover:opacity-90"
              >
                <LogOut className="h-3.5 w-3.5" />
                {user ? 'Sign Out' : 'Open Sign In Screen'}
              </button>
            </div>
          </div>

          {/* Interactive Home Screen Widgets Simulator */}
          <div className="space-y-4">
            {/* Android Jetpack Glance interactive widget */}
            <div className="rounded-2xl border border-line bg-[#182230] p-4 text-white shadow-sm">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <Smartphone className="h-3.5 w-3.5 text-emerald-300" />
                  Android Glance Widget (Interactive)
                </span>
                <span className="text-[11px] text-white/60">Direct local DB write</span>
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={widgetEntityId}
                    onChange={(e) => setWidgetEntityId(e.target.value)}
                    className="min-h-[38px] rounded-lg bg-white/10 px-2.5 text-xs text-white focus:outline-white"
                  >
                    {entities.map((ent) => (
                      <option key={ent.id} value={ent.id} className="text-ink">
                        {ent.name}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/10 p-0.5">
                    <button
                      type="button"
                      onClick={() => setWidgetDir('out')}
                      className={`rounded-md text-xs font-medium ${widgetDir === 'out' ? 'bg-white text-ink' : 'text-white/75'}`}
                    >
                      <ArrowUpRight className="inline h-3 w-3" /> Out
                    </button>
                    <button
                      type="button"
                      onClick={() => setWidgetDir('in')}
                      className={`rounded-md text-xs font-medium ${widgetDir === 'in' ? 'bg-white text-ink' : 'text-white/75'}`}
                    >
                      <ArrowDownLeft className="inline h-3 w-3" /> In
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={widgetAmount}
                    onChange={(e) => setWidgetAmount(e.target.value)}
                    className="min-h-[40px] w-28 rounded-lg bg-white/10 px-3 font-mono text-sm tabular-nums text-white"
                  />
                  <input
                    type="text"
                    value={widgetNote}
                    onChange={(e) => setWidgetNote(e.target.value)}
                    placeholder="Note"
                    className="min-h-[40px] flex-1 rounded-lg bg-white/10 px-3 text-xs text-white placeholder:text-white/50"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAndroidWidgetSave()}
                    className="min-h-[40px] shrink-0 rounded-lg bg-[#16A34A] px-3.5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            {/* iOS WidgetKit tap-to-open-prefilled */}
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="mb-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">iOS WidgetKit (Tap-to-Open Pre-filled)</span>
                <span className="text-[11px] text-ink-muted">App Group + Shortcuts</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onOpenQuickEntryPrefill({
                      entityId: entities[0]?.id,
                      direction: 'out',
                      amount: '25.00',
                      note: 'Quick expense',
                      source: 'iOS Lock Screen Shortcut',
                    })
                  }
                  className="rounded-xl border border-line bg-canvas p-3 text-left transition-colors hover:border-accent"
                >
                  <div className="text-xs font-semibold text-ink">Log $25 Expense</div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    {entities[0]?.name ?? 'Primary Book'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenQuickEntryPrefill({
                      entityId: entities[1]?.id ?? entities[0]?.id,
                      direction: 'in',
                      amount: '150.00',
                      note: 'Counter sale',
                      source: 'iOS Home Screen Widget',
                    })
                  }
                  className="rounded-xl border border-line bg-canvas p-3 text-left transition-colors hover:border-accent"
                >
                  <div className="text-xs font-semibold text-inflow">Log $150 Income</div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">
                    {entities[1]?.name ?? entities[0]?.name ?? 'Book'}
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BARE REACT NATIVE ARCHITECTURE BLUEPRINT */}
      {tab === 'rn-spec' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-surface p-5">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-accent" />
              <h3 className="text-sm font-semibold text-ink">Bare React Native + WatermelonDB Reference</h3>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              This live web app mirrors the exact 10-table schema, cursor-based <span className="font-mono">/sync</span> protocol, Sanctum per-device auth, and outbox conflict engine ready for a bare React Native target.
            </p>
          </div>

          {(
            [
              { key: 'schema', title: '1. WatermelonDB Schema & Outbox Table' },
              { key: 'sync', title: '2. Sanctum Keychain & /sync Engine' },
              { key: 'widgets', title: '3. Android Glance & iOS WidgetKit Bridge' },
            ] as const
          ).map((block) => (
            <div key={block.key} className="overflow-hidden rounded-xl border border-line bg-surface">
              <div className="flex items-center justify-between border-b border-line bg-canvas px-4 py-2.5">
                <span className="text-xs font-semibold text-ink">{block.title}</span>
                <button
                  type="button"
                  onClick={() => void copyCode(block.key, RN_SPEC_SNIPPETS[block.key])}
                  className="flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  {copiedKey === block.key ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto bg-[#0F172A] p-4 font-mono text-xs leading-relaxed text-slate-200">
                <code>{RN_SPEC_SNIPPETS[block.key]}</code>
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
