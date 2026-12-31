import { createStarterWorkspaceData } from '../shared/seedData.ts';
import {
  SYNC_TABLES,
  type AnySyncedRecord,
  type DatasetSnapshot,
  type MonthCloseRecord,
  type OutboxOp,
  type OutboxOperation,
  type PayrollPaymentRecord,
  type RejectedOpResult,
  type SyncTableName,
  type TableRecordMap,
  type TransactionRecord,
} from '../shared/types.ts';

const DB_NAME = 'foliobooks_offline_v1';
const DB_VERSION = 1;

export interface LocalDbState {
  ready: boolean;
  data: DatasetSnapshot;
  outbox: OutboxOp[];
  cursor: number | null;
  lastSyncedAt: string | null;
  deviceId: string;
  lastUsedAccounts: Record<string, string>;
  activeEntityId: string; // entity UUID or 'all'
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function emptyDataset(): DatasetSnapshot {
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

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const table of SYNC_TABLES) {
        if (!db.objectStoreNames.contains(table)) {
          db.createObjectStore(table, { keyPath: 'id' });
        }
      }
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'op_id' });
      }
      if (!db.objectStoreNames.contains('sync_meta')) {
        db.createObjectStore('sync_meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function idbPutMany(storeName: string, records: unknown[]): Promise<void> {
  if (records.length === 0) return;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const rec of records) {
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Keep memory state functional if storage quota or privacy mode blocks IDB
  }
}

async function idbDeleteMany(storeName: string, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const k of keys) {
        store.delete(k);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB delete error
  }
}

async function idbClearStore(storeName: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

type Listener = () => void;

class ReactiveLocalDB {
  private state: LocalDbState = {
    ready: false,
    data: emptyDataset(),
    outbox: [],
    cursor: null,
    lastSyncedAt: null,
    deviceId: '',
    lastUsedAccounts: {},
    activeEntityId: 'all',
  };

  private listeners = new Set<Listener>();
  private initPromise: Promise<void> | null = null;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit() {
    this.state = { ...this.state };
    for (const listener of this.listeners) {
      listener();
    }
  }

  getSnapshot = (): LocalDbState => this.state;

  async init(): Promise<void> {
    if (this.state.ready) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const data = emptyDataset();
      await Promise.all(
        SYNC_TABLES.map(async (table) => {
          const rows = await idbGetAll<AnySyncedRecord>(table);
          (data[table] as AnySyncedRecord[]) = rows;
        })
      );

      const outbox = await idbGetAll<OutboxOp>('outbox');
      outbox.sort((a, b) => a.created_at.localeCompare(b.created_at));

      const metaRows = await idbGetAll<{ key: string; value: unknown }>('sync_meta');
      const meta = new Map<string, unknown>();
      for (const row of metaRows) {
        meta.set(row.key, row.value);
      }

      let deviceId = typeof meta.get('device_id') === 'string' ? (meta.get('device_id') as string) : '';
      if (!deviceId) {
        deviceId = `dev-${generateId().slice(0, 12)}`;
        await idbPutMany('sync_meta', [{ key: 'device_id', value: deviceId }]);
      }

      const cursorRaw = meta.get('cursor');
      const cursor = typeof cursorRaw === 'number' && Number.isFinite(cursorRaw) ? cursorRaw : null;
      const lastSyncedAt = typeof meta.get('last_synced_at') === 'string' ? (meta.get('last_synced_at') as string) : null;
      const lastUsedAccounts =
        meta.get('last_used_accounts') && typeof meta.get('last_used_accounts') === 'object'
          ? (meta.get('last_used_accounts') as Record<string, string>)
          : {};

      const storedEntityId = typeof meta.get('active_entity_id') === 'string' ? (meta.get('active_entity_id') as string) : '';
      const activeEntities = data.entities.filter((e) => !e.is_deleted);
      let activeEntityId = 'all';
      if (storedEntityId === 'all' || activeEntities.some((e) => e.id === storedEntityId)) {
        activeEntityId = storedEntityId;
      } else if (activeEntities.length > 0) {
        activeEntityId = activeEntities[0].id;
      }

      this.state = {
        ready: true,
        data,
        outbox,
        cursor,
        lastSyncedAt,
        deviceId,
        lastUsedAccounts,
        activeEntityId,
      };
      this.emit();
    })();

    return this.initPromise;
  }

  async setActiveEntity(entityId: string): Promise<void> {
    this.state = { ...this.state, activeEntityId: entityId };
    this.emit();
    await idbPutMany('sync_meta', [{ key: 'active_entity_id', value: entityId }]);
  }

  async setLastUsedAccount(entityId: string, accountId: string): Promise<void> {
    const next = { ...this.state.lastUsedAccounts, [entityId]: accountId };
    this.state = { ...this.state, lastUsedAccounts: next };
    this.emit();
    await idbPutMany('sync_meta', [{ key: 'last_used_accounts', value: next }]);
  }

  async seedOfflineWorkspaceIfEmpty(ownerName = 'Local User', ownerEmail = 'offline@device.local'): Promise<void> {
    await this.init();
    if (this.state.data.entities.length > 0) return;

    const starter = createStarterWorkspaceData(
      'local-owner',
      ownerEmail,
      ownerName,
      this.state.deviceId
    );
    const firstEntity = starter.entities[0]?.id ?? 'all';
    this.state = {
      ...this.state,
      data: starter,
      activeEntityId: this.state.activeEntityId === 'all' ? firstEntity : this.state.activeEntityId,
    };
    this.emit();

    await Promise.all(SYNC_TABLES.map((t) => idbPutMany(t, starter[t])));
    await idbPutMany('sync_meta', [{ key: 'active_entity_id', value: this.state.activeEntityId }]);
  }

  isDateLocked(entityId: string, dateStr: string): MonthCloseRecord | null {
    if (!dateStr || dateStr.length < 7) return null;
    const period = dateStr.slice(0, 7);
    return (
      this.state.data.month_closes.find(
        (mc) => !mc.is_deleted && mc.entity_id === entityId && mc.period_month === period && mc.status === 'closed'
      ) ?? null
    );
  }

  async writeRecord<K extends SyncTableName>(
    table: K,
    record: Omit<TableRecordMap[K], 'updated_at' | 'updated_by_device_id' | 'created_at' | 'is_deleted'> & {
      created_at?: string;
      is_deleted?: boolean;
    },
    operation: OutboxOperation = 'upsert',
    options?: { skipOutbox?: boolean; customUpdatedAt?: string }
  ): Promise<TableRecordMap[K]> {
    await this.init();
    const nowIso = options?.customUpdatedAt ?? new Date().toISOString();
    const existingList = this.state.data[table] as TableRecordMap[K][];
    const existing = existingList.find((r) => r.id === record.id);

    const fullRecord = {
      ...record,
      is_deleted: operation === 'delete' ? true : Boolean(record.is_deleted ?? existing?.is_deleted ?? false),
      created_at: record.created_at ?? existing?.created_at ?? nowIso,
      updated_at: nowIso,
      updated_by_device_id: this.state.deviceId,
    } as TableRecordMap[K];

    // Update memory state synchronously for instant reactive UI
    const nextList = existing
      ? existingList.map((r) => (r.id === fullRecord.id ? fullRecord : r))
      : [...existingList, fullRecord];

    const nextData = {
      ...this.state.data,
      [table]: nextList,
    };

    let nextOutbox = this.state.outbox;
    let newOp: OutboxOp | null = null;

    if (!options?.skipOutbox) {
      // Collapse pending (not rejected) ops for the same table+record to keep queue crisp
      const prevPending = this.state.outbox.find(
        (op) => op.table_name === table && op.record_id === fullRecord.id && op.status === 'pending'
      );
      newOp = {
        op_id: generateId(),
        table_name: table,
        record_id: fullRecord.id,
        operation,
        payload: fullRecord,
        base_updated_at: prevPending ? prevPending.base_updated_at : existing?.updated_at ?? null,
        created_at: nowIso,
        status: 'pending',
        error_code: null,
        error_reason: null,
        attempts: 0,
      };
      nextOutbox = [
        ...this.state.outbox.filter(
          (op) => !(op.table_name === table && op.record_id === fullRecord.id && op.status === 'pending')
        ),
        newOp,
      ];
    }

    this.state = {
      ...this.state,
      data: nextData,
      outbox: nextOutbox,
    };
    this.emit();

    await idbPutMany(table, [fullRecord]);
    if (newOp) {
      // Remove superseded pending ops from IDB
      const superseded = this.state.outbox.filter(
        (op) => op.table_name === table && op.record_id === fullRecord.id && op.op_id !== newOp!.op_id && op.status === 'pending'
      );
      await idbDeleteMany('outbox', superseded.map((o) => o.op_id));
      await idbPutMany('outbox', [newOp]);
    }

    return fullRecord;
  }

  async softDeleteRecord<K extends SyncTableName>(table: K, id: string): Promise<void> {
    await this.init();
    const existing = (this.state.data[table] as TableRecordMap[K][]).find((r) => r.id === id);
    if (!existing) return;
    await this.writeRecord(table, { ...existing, is_deleted: true }, 'delete');
  }

  async recordPayrollPayment(params: {
    entityId: string;
    employeeId: string;
    accountId: string;
    amount: number;
    paidOn: string;
    note: string;
    payrollRunId?: string | null;
  }): Promise<{ payment: PayrollPaymentRecord; transaction: TransactionRecord }> {
    await this.init();
    // Pick payroll category or fallback to first outflow category
    const payrollCat =
      this.state.data.categories.find((c) => !c.is_deleted && c.entity_id === params.entityId && c.is_payroll && !c.parent_id) ||
      this.state.data.categories.find((c) => !c.is_deleted && c.entity_id === params.entityId && c.direction !== 'in');

    const emp = this.state.data.employees.find((e) => e.id === params.employeeId);
    const txId = generateId();
    const payId = generateId();

    const transaction = await this.writeRecord('transactions', {
      id: txId,
      entity_id: params.entityId,
      account_id: params.accountId,
      category_id: payrollCat?.id ?? '',
      subcategory_id: null,
      employee_id: params.employeeId,
      direction: 'out',
      amount: params.amount,
      occurred_on: params.paidOn,
      note: params.note || `Payroll · ${emp?.name ?? 'Employee'}`,
      month_close_id: null,
    });

    const payment = await this.writeRecord('payroll_payments', {
      id: payId,
      entity_id: params.entityId,
      payroll_run_id: params.payrollRunId ?? null,
      employee_id: params.employeeId,
      account_id: params.accountId,
      transaction_id: txId,
      amount: params.amount,
      paid_on: params.paidOn,
      note: params.note || `Payroll · ${emp?.name ?? 'Employee'}`,
    });

    await this.setLastUsedAccount(params.entityId, params.accountId);
    return { payment, transaction };
  }

  async markOutboxSyncing(opIds: string[]): Promise<void> {
    if (opIds.length === 0) return;
    const idSet = new Set(opIds);
    const nextOutbox = this.state.outbox.map((op) =>
      idSet.has(op.op_id) ? { ...op, status: 'syncing' as const, attempts: op.attempts + 1 } : op
    );
    this.state = { ...this.state, outbox: nextOutbox };
    this.emit();
    await idbPutMany('outbox', nextOutbox.filter((op) => idSet.has(op.op_id)));
  }

  async resetSyncingToPending(opIds: string[]): Promise<void> {
    if (opIds.length === 0) return;
    const idSet = new Set(opIds);
    const nextOutbox = this.state.outbox.map((op) =>
      idSet.has(op.op_id) && op.status === 'syncing' ? { ...op, status: 'pending' as const } : op
    );
    this.state = { ...this.state, outbox: nextOutbox };
    this.emit();
    await idbPutMany('outbox', nextOutbox.filter((op) => idSet.has(op.op_id)));
  }

  async applySyncResult(params: {
    cursor: number;
    serverTime: string;
    isFullRestore: boolean;
    acceptedOpIds: string[];
    rejected: RejectedOpResult[];
    changes: Record<SyncTableName, AnySyncedRecord[]>;
  }): Promise<void> {
    const nextData: DatasetSnapshot = params.isFullRestore
      ? emptyDataset()
      : {
          entities: [...this.state.data.entities],
          entity_members: [...this.state.data.entity_members],
          accounts: [...this.state.data.accounts],
          categories: [...this.state.data.categories],
          employees: [...this.state.data.employees],
          transactions: [...this.state.data.transactions],
          transfers: [...this.state.data.transfers],
          payroll_runs: [...this.state.data.payroll_runs],
          payroll_payments: [...this.state.data.payroll_payments],
          month_closes: [...this.state.data.month_closes],
        };

    const acceptedSet = new Set(params.acceptedOpIds);
    const rejectedMap = new Map<string, RejectedOpResult>();
    for (const r of params.rejected) {
      rejectedMap.set(r.op_id, r);
    }

    // Track records that still have rejected local edits so server restore doesn't silently overwrite user's review item
    const rejectedRecordKeys = new Set<string>(
      params.rejected.map((r) => `${r.table_name}:${r.record_id}`)
    );

    const changedToWrite: Array<{ table: SyncTableName; records: AnySyncedRecord[] }> = [];

    for (const table of SYNC_TABLES) {
      const incoming = params.changes[table] ?? [];
      if (params.isFullRestore) {
        (nextData[table] as AnySyncedRecord[]) = incoming;
        await idbClearStore(table);
        await idbPutMany(table, incoming);
      } else if (incoming.length > 0) {
        const byId = new Map<string, AnySyncedRecord>();
        for (const existing of nextData[table] as AnySyncedRecord[]) {
          byId.set(existing.id, existing);
        }
        const toPut: AnySyncedRecord[] = [];
        for (const rec of incoming) {
          if (rejectedRecordKeys.has(`${table}:${rec.id}`)) {
            continue;
          }
          byId.set(rec.id, rec);
          toPut.push(rec);
        }
        (nextData[table] as AnySyncedRecord[]) = Array.from(byId.values());
        changedToWrite.push({ table, records: toPut });
      }
    }

    for (const batch of changedToWrite) {
      await idbPutMany(batch.table, batch.records);
    }

    // Update outbox: remove accepted ops, mark rejected ops with error details
    const updatedOutbox: OutboxOp[] = [];
    const opsToDelete: string[] = [];
    const opsToUpdate: OutboxOp[] = [];

    for (const op of this.state.outbox) {
      if (acceptedSet.has(op.op_id)) {
        opsToDelete.push(op.op_id);
        continue;
      }
      const rej = rejectedMap.get(op.op_id);
      if (rej) {
        const updated: OutboxOp = {
          ...op,
          status: 'rejected',
          error_code: rej.code,
          error_reason: rej.reason,
        };
        updatedOutbox.push(updated);
        opsToUpdate.push(updated);
      } else {
        updatedOutbox.push(op.status === 'syncing' ? { ...op, status: 'pending' } : op);
      }
    }

    await idbDeleteMany('outbox', opsToDelete);
    await idbPutMany('outbox', opsToUpdate);

    // Ensure activeEntityId points to a valid entity
    const liveEntities = nextData.entities.filter((e) => !e.is_deleted);
    let nextActiveEntityId = this.state.activeEntityId;
    if (nextActiveEntityId !== 'all' && !liveEntities.some((e) => e.id === nextActiveEntityId)) {
      nextActiveEntityId = liveEntities[0]?.id ?? 'all';
    }

    this.state = {
      ...this.state,
      data: nextData,
      outbox: updatedOutbox,
      cursor: params.cursor,
      lastSyncedAt: params.serverTime,
      activeEntityId: nextActiveEntityId,
    };
    this.emit();

    await idbPutMany('sync_meta', [
      { key: 'cursor', value: params.cursor },
      { key: 'last_synced_at', value: params.serverTime },
      { key: 'active_entity_id', value: nextActiveEntityId },
    ]);
  }

  async retryRejectedOp(opId: string): Promise<void> {
    const op = this.state.outbox.find((o) => o.op_id === opId);
    if (!op) return;
    // Update base_updated_at to null on explicit user force-retry for VERSION_CONFLICT so user wins
    const updated: OutboxOp = {
      ...op,
      status: 'pending',
      error_code: null,
      error_reason: null,
      base_updated_at: op.error_code === 'VERSION_CONFLICT' ? null : op.base_updated_at,
      payload: {
        ...op.payload,
        updated_at: new Date().toISOString(),
        updated_by_device_id: this.state.deviceId,
      },
    };
    const nextOutbox = this.state.outbox.map((o) => (o.op_id === opId ? updated : o));
    this.state = { ...this.state, outbox: nextOutbox };
    this.emit();
    await idbPutMany('outbox', [updated]);
  }

  async discardRejectedOp(opId: string): Promise<void> {
    const nextOutbox = this.state.outbox.filter((o) => o.op_id !== opId);
    this.state = { ...this.state, outbox: nextOutbox };
    this.emit();
    await idbDeleteMany('outbox', [opId]);
  }

  async resetCursorForFullRestore(): Promise<void> {
    this.state = { ...this.state, cursor: null };
    this.emit();
    await idbDeleteMany('sync_meta', ['cursor']);
  }

  async clearAllLocal(): Promise<void> {
    await Promise.all(SYNC_TABLES.map((t) => idbClearStore(t)));
    await idbClearStore('outbox');
    await idbDeleteMany('sync_meta', ['cursor', 'last_synced_at']);
    this.state = {
      ...this.state,
      data: emptyDataset(),
      outbox: [],
      cursor: null,
      lastSyncedAt: null,
      activeEntityId: 'all',
    };
    this.emit();
  }
}

export const localDb = new ReactiveLocalDB();
