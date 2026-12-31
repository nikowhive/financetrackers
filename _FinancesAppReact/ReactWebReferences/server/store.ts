import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createStarterWorkspaceData } from '../src/shared/seedData.ts';
import {
  SYNC_TABLES,
  type AnySyncedRecord,
  type DatasetSnapshot,
  type MonthCloseRecord,
  type RejectedOpResult,
  type SyncRequestBody,
  type SyncResponseBody,
  type SyncTableName,
  type TransactionRecord,
  type TransferRecord,
  type PayrollPaymentRecord,
} from '../src/shared/types.ts';

interface StoredUser {
  id: string;
  email: string;
  name: string;
  workspace_id: string;
  password_salt: string;
  password_hash: string;
  created_at: string;
}

interface StoredToken {
  token_hash: string;
  user_id: string;
  device_id: string;
  device_name: string;
  created_at: string;
  last_used_at: string;
}

interface ChangeLogEntry {
  cursor: number;
  table_name: SyncTableName;
  record_id: string;
}

interface StoredWorkspace {
  id: string;
  owner_id: string;
  cursor: number;
  tables: Record<SyncTableName, Record<string, AnySyncedRecord>>;
  changelog: ChangeLogEntry[];
}

interface DiskStore {
  users: StoredUser[];
  tokens: StoredToken[];
  workspaces: Record<string, StoredWorkspace>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.resolve(DATA_DIR, 'foliobooks-store.json');

function ensureSafeStorePath(): string {
  const resolvedBase = path.resolve(DATA_DIR);
  const resolvedFile = path.resolve(STORE_FILE);
  if (!resolvedFile.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid store file path');
  }
  if (!fs.existsSync(resolvedBase)) {
    fs.mkdirSync(resolvedBase, { recursive: true });
  }
  return resolvedFile;
}

function emptyTables(): Record<SyncTableName, Record<string, AnySyncedRecord>> {
  return {
    entities: {},
    entity_members: {},
    accounts: {},
    categories: {},
    employees: {},
    transactions: {},
    transfers: {},
    payroll_runs: {},
    payroll_payments: {},
    month_closes: {},
  };
}

let memoryStore: DiskStore | null = null;

function loadStore(): DiskStore {
  if (memoryStore) return memoryStore;
  const filePath = ensureSafeStorePath();
  if (fs.existsSync(filePath)) {
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as DiskStore;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.tokens) && parsed.workspaces) {
        memoryStore = parsed;
        return memoryStore;
      }
    } catch {
      // Corrupt store file fallback: initialize fresh in memory
    }
  }
  memoryStore = { users: [], tokens: [], workspaces: {} };
  return memoryStore;
}

function saveStore(store: DiskStore): void {
  const filePath = ensureSafeStorePath();
  const tempPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempPath, filePath);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function snapshotToWorkspace(
  workspaceId: string,
  ownerId: string,
  snapshot: DatasetSnapshot
): StoredWorkspace {
  const tables = emptyTables();
  const changelog: ChangeLogEntry[] = [];
  let cursor = 0;

  for (const table of SYNC_TABLES) {
    const records = snapshot[table];
    for (const rec of records) {
      tables[table][rec.id] = rec;
      cursor += 1;
      changelog.push({ cursor, table_name: table, record_id: rec.id });
    }
  }

  return {
    id: workspaceId,
    owner_id: ownerId,
    cursor,
    tables,
    changelog,
  };
}

export function getAuthStatus(): { has_users: boolean; user_count: number } {
  const store = loadStore();
  return { has_users: store.users.length > 0, user_count: store.users.length };
}

export function registerUser(params: {
  email: string;
  password: string;
  name: string;
  device_id: string;
  device_name: string;
}): { token: string; user: { id: string; email: string; name: string; workspace_id: string }; device_id: string } {
  const store = loadStore();
  const emailNorm = params.email.trim().toLowerCase();

  if (store.users.some((u) => u.email === emailNorm)) {
    throw new Error('EMAIL_EXISTS');
  }

  const userId = crypto.randomUUID();
  const workspaceId = crypto.randomUUID();
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(params.password, salt);
  const nowIso = new Date().toISOString();

  const user: StoredUser = {
    id: userId,
    email: emailNorm,
    name: params.name.trim() || emailNorm.split('@')[0],
    workspace_id: workspaceId,
    password_salt: salt,
    password_hash: passwordHash,
    created_at: nowIso,
  };

  const starterData = createStarterWorkspaceData(user.id, user.email, user.name, 'server-seed');
  const workspace = snapshotToWorkspace(workspaceId, userId, starterData);

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenRecord: StoredToken = {
    token_hash: hashToken(rawToken),
    user_id: user.id,
    device_id: params.device_id,
    device_name: params.device_name.slice(0, 80),
    created_at: nowIso,
    last_used_at: nowIso,
  };

  store.users.push(user);
  store.workspaces[workspaceId] = workspace;
  store.tokens.push(tokenRecord);
  saveStore(store);

  return {
    token: rawToken,
    device_id: params.device_id,
    user: { id: user.id, email: user.email, name: user.name, workspace_id: user.workspace_id },
  };
}

export function loginUser(params: {
  email: string;
  password: string;
  device_id: string;
  device_name: string;
}): { token: string; user: { id: string; email: string; name: string; workspace_id: string }; device_id: string } | null {
  const store = loadStore();
  const emailNorm = params.email.trim().toLowerCase();
  const user = store.users.find((u) => u.email === emailNorm);
  if (!user) return null;
  if (!verifyPassword(params.password, user.password_salt, user.password_hash)) return null;

  const nowIso = new Date().toISOString();
  const rawToken = crypto.randomBytes(32).toString('hex');

  // Rotate any existing token for this same user+device_id (Sanctum per-device discipline)
  store.tokens = store.tokens.filter(
    (t) => !(t.user_id === user.id && t.device_id === params.device_id)
  );

  store.tokens.push({
    token_hash: hashToken(rawToken),
    user_id: user.id,
    device_id: params.device_id,
    device_name: params.device_name.slice(0, 80),
    created_at: nowIso,
    last_used_at: nowIso,
  });

  saveStore(store);

  return {
    token: rawToken,
    device_id: params.device_id,
    user: { id: user.id, email: user.email, name: user.name, workspace_id: user.workspace_id },
  };
}

export function authenticateToken(rawToken: string): {
  user: { id: string; email: string; name: string; workspace_id: string };
  device_id: string;
} | null {
  if (!rawToken || rawToken.length < 16) return null;
  const store = loadStore();
  const hashed = hashToken(rawToken);
  const tokenRecord = store.tokens.find((t) => t.token_hash === hashed);
  if (!tokenRecord) return null;
  const user = store.users.find((u) => u.id === tokenRecord.user_id);
  if (!user) return null;
  tokenRecord.last_used_at = new Date().toISOString();
  return {
    device_id: tokenRecord.device_id,
    user: { id: user.id, email: user.email, name: user.name, workspace_id: user.workspace_id },
  };
}

export function revokeToken(rawToken: string): boolean {
  const store = loadStore();
  const hashed = hashToken(rawToken);
  const before = store.tokens.length;
  store.tokens = store.tokens.filter((t) => t.token_hash !== hashed);
  if (store.tokens.length !== before) {
    saveStore(store);
    return true;
  }
  return false;
}

function isMonthClosed(
  workspace: StoredWorkspace,
  entityId: string,
  dateStr: string | undefined
): MonthCloseRecord | null {
  if (!dateStr || typeof dateStr !== 'string' || dateStr.length < 7) return null;
  const period = dateStr.slice(0, 7);
  const closes = Object.values(workspace.tables.month_closes) as MonthCloseRecord[];
  return (
    closes.find(
      (mc) => !mc.is_deleted && mc.entity_id === entityId && mc.period_month === period && mc.status === 'closed'
    ) ?? null
  );
}

function emptyChanges(): Record<SyncTableName, AnySyncedRecord[]> {
  return {
    entities: [],
    entity_members: [],
    accounts: [],
    categories: [],
    employees: [],
    transactions: [],
    transfers: [],
    payroll_runs: [],
    payroll_payments: [],
    month_closes: [],
  };
}

export function applySync(
  workspaceId: string,
  body: SyncRequestBody,
  authenticatedDeviceId: string
): SyncResponseBody {
  const store = loadStore();
  let workspace = store.workspaces[workspaceId];
  if (!workspace) {
    workspace = {
      id: workspaceId,
      owner_id: '',
      cursor: 0,
      tables: emptyTables(),
      changelog: [],
    };
    store.workspaces[workspaceId] = workspace;
  }

  const incomingCursor = typeof body.cursor === 'number' && Number.isFinite(body.cursor) && body.cursor >= 0
    ? Math.floor(body.cursor)
    : null;
  const isFullRestore = incomingCursor === null;
  const serverTime = new Date().toISOString();

  const accepted_op_ids: string[] = [];
  const rejected: RejectedOpResult[] = [];
  const touchedThisSync = new Set<string>();

  const ops = Array.isArray(body.ops) ? body.ops : [];

  for (const op of ops) {
    if (!op || typeof op.op_id !== 'string' || typeof op.record_id !== 'string') {
      continue;
    }
    if (!SYNC_TABLES.includes(op.table_name)) {
      rejected.push({
        op_id: op.op_id,
        table_name: op.table_name,
        record_id: op.record_id,
        code: 'VALIDATION_ERROR',
        reason: `Unknown table "${String(op.table_name)}".`,
        server_record: null,
      });
      continue;
    }

    const payload = op.payload as AnySyncedRecord | undefined;
    if (!payload || typeof payload !== 'object' || payload.id !== op.record_id) {
      rejected.push({
        op_id: op.op_id,
        table_name: op.table_name,
        record_id: op.record_id,
        code: 'VALIDATION_ERROR',
        reason: 'Payload record ID mismatch or invalid record format.',
        server_record: workspace.tables[op.table_name][op.record_id] ?? null,
      });
      continue;
    }

    const existing = workspace.tables[op.table_name][op.record_id];

    // Enforce closed-month lock on transactions, transfers, and payroll payments
    if (op.table_name === 'transactions') {
      const tx = payload as TransactionRecord;
      if (typeof tx.amount !== 'number' || !Number.isFinite(tx.amount) || tx.amount <= 0) {
        rejected.push({
          op_id: op.op_id,
          table_name: op.table_name,
          record_id: op.record_id,
          code: 'VALIDATION_ERROR',
          reason: 'Transaction amount must be a positive number.',
          server_record: existing ?? null,
        });
        continue;
      }
      const lock = isMonthClosed(workspace, tx.entity_id, tx.occurred_on)
        || (existing ? isMonthClosed(workspace, (existing as TransactionRecord).entity_id, (existing as TransactionRecord).occurred_on) : null);
      if (lock) {
        rejected.push({
          op_id: op.op_id,
          table_name: op.table_name,
          record_id: op.record_id,
          code: 'MONTH_CLOSED',
          reason: `Period ${lock.period_month} is locked. Reopen the month with a reason before saving changes.`,
          server_record: existing ?? null,
        });
        continue;
      }
    }

    if (op.table_name === 'transfers') {
      const tr = payload as TransferRecord;
      const lock = isMonthClosed(workspace, tr.entity_id, tr.occurred_on);
      if (lock) {
        rejected.push({
          op_id: op.op_id,
          table_name: op.table_name,
          record_id: op.record_id,
          code: 'MONTH_CLOSED',
          reason: `Period ${lock.period_month} is locked for transfers. Reopen the month to edit.`,
          server_record: existing ?? null,
        });
        continue;
      }
    }

    if (op.table_name === 'payroll_payments') {
      const pp = payload as PayrollPaymentRecord;
      const lock = isMonthClosed(workspace, pp.entity_id, pp.paid_on);
      if (lock) {
        rejected.push({
          op_id: op.op_id,
          table_name: op.table_name,
          record_id: op.record_id,
          code: 'MONTH_CLOSED',
          reason: `Period ${lock.period_month} is closed. Reopen it before recording payroll changes.`,
          server_record: existing ?? null,
        });
        continue;
      }
    }

    // Conflict check: if record exists on server and was updated more recently by a DIFFERENT device
    // than the client's base_updated_at snapshot, reject so user can review explicitly!
    if (existing && op.base_updated_at && existing.updated_by_device_id !== authenticatedDeviceId) {
      const serverTs = Date.parse(existing.updated_at);
      const baseTs = Date.parse(op.base_updated_at);
      if (Number.isFinite(serverTs) && Number.isFinite(baseTs) && serverTs > baseTs) {
        rejected.push({
          op_id: op.op_id,
          table_name: op.table_name,
          record_id: op.record_id,
          code: 'VERSION_CONFLICT',
          reason: `Newer edit exists from device ${existing.updated_by_device_id.slice(0, 8)} (${existing.updated_at.slice(11, 19)} UTC).`,
          server_record: existing,
        });
        continue;
      }
    }

    // Accept op and advance server cursor
    const normalizedRecord: AnySyncedRecord = {
      ...payload,
      is_deleted: op.operation === 'delete' ? true : Boolean(payload.is_deleted),
      updated_at: payload.updated_at || serverTime,
      updated_by_device_id: authenticatedDeviceId,
    };

    workspace.tables[op.table_name][op.record_id] = normalizedRecord;
    workspace.cursor += 1;
    workspace.changelog.push({
      cursor: workspace.cursor,
      table_name: op.table_name,
      record_id: op.record_id,
    });
    touchedThisSync.add(`${op.table_name}:${op.record_id}`);
    accepted_op_ids.push(op.op_id);
  }

  // Keep changelog bounded for long sessions (retain latest 5000 entries)
  if (workspace.changelog.length > 5000) {
    workspace.changelog = workspace.changelog.slice(-5000);
  }

  const changes = emptyChanges();
  if (isFullRestore) {
    for (const table of SYNC_TABLES) {
      changes[table] = Object.values(workspace.tables[table]);
    }
  } else {
    const seen = new Set<string>();
    for (const entry of workspace.changelog) {
      if (entry.cursor > (incomingCursor as number)) {
        const key = `${entry.table_name}:${entry.record_id}`;
        if (!seen.has(key)) {
          seen.add(key);
          const rec = workspace.tables[entry.table_name][entry.record_id];
          if (rec) {
            changes[entry.table_name].push(rec);
          }
        }
      }
    }
  }

  saveStore(store);

  return {
    cursor: workspace.cursor,
    server_time: serverTime,
    is_full_restore: isFullRestore,
    accepted_op_ids,
    rejected,
    changes,
  };
}

export function simulateRemoteDeviceConflict(
  workspaceId: string,
  targetTransactionId?: string
): { record: TransactionRecord; remote_device_id: string } | null {
  const store = loadStore();
  const workspace = store.workspaces[workspaceId];
  if (!workspace) return null;

  const allTx = Object.values(workspace.tables.transactions) as TransactionRecord[];
  const target =
    (targetTransactionId
      ? (workspace.tables.transactions[targetTransactionId] as TransactionRecord | undefined)
      : undefined) ||
    allTx.find((t) => !t.is_deleted);

  if (!target) return null;

  const remoteDeviceId = 'iphone-secondary-94b2';
  const bumpedTime = new Date(Date.now() + 2000).toISOString();
  const updated: TransactionRecord = {
    ...target,
    note: `${target.note.replace(/\s*\(edited on iPhone\)$/i, '')} (edited on iPhone)`,
    amount: Math.round((target.amount + 25) * 100) / 100,
    updated_at: bumpedTime,
    updated_by_device_id: remoteDeviceId,
  };

  workspace.tables.transactions[target.id] = updated;
  workspace.cursor += 1;
  workspace.changelog.push({
    cursor: workspace.cursor,
    table_name: 'transactions',
    record_id: target.id,
  });
  saveStore(store);

  return { record: updated, remote_device_id: remoteDeviceId };
}
