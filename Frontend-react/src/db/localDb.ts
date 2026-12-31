import {
  SYNC_TABLES,
  type AnySyncedRecord,
  type DatasetSnapshot,
  type PayrollPaymentRecord,
  type SyncTableName,
} from '../shared/types';
import type { OutboxItem } from '../shared/outbox';

export interface LocalDbSnapshot {
  ready: boolean;
  deviceId: string | null;
  cursor: string | null;
  activeEntityId: string;
  lastUsedAccounts: Record<string, string>;
  data: DatasetSnapshot;
  outbox: OutboxItem[];
}

function emptyData(): DatasetSnapshot {
  const data = {} as DatasetSnapshot;
  for (const table of SYNC_TABLES) {
    data[table] = [] as never;
  }
  return data;
}

function initialState(): LocalDbSnapshot {
  return {
    ready: true,
    deviceId: null,
    cursor: null,
    activeEntityId: 'all',
    lastUsedAccounts: {},
    data: emptyData(),
    outbox: [],
  };
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * In-memory data store. No IndexedDB/localStorage persistence by design:
 * all state is held purely in memory for the lifetime of the page.
 */
class LocalDbStore {
  private state: LocalDbSnapshot = initialState();

  private listeners = new Set<() => void>();

  init(): void {
    // Nothing to load: state starts empty in memory each session.
  }

  getSnapshot(): LocalDbSnapshot {
    return this.state;
  }

  subscribe(callback: () => void): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  private emit(partial: Partial<LocalDbSnapshot>): void {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((listener) => listener());
  }

  setDeviceId(deviceId: string | null): void {
    this.emit({ deviceId });
  }

  setCursor(cursor: string | null): void {
    this.emit({ cursor });
  }

  setActiveEntity(entityId: string): void {
    this.emit({ activeEntityId: entityId });
  }

  setLastUsedAccount(entityId: string, accountId: string): void {
    this.emit({ lastUsedAccounts: { ...this.state.lastUsedAccounts, [entityId]: accountId } });
  }

  writeRecord<T extends SyncTableName>(table: T, record: DatasetSnapshot[T][number]): void {
    const list = this.state.data[table] as AnySyncedRecord[];
    const idx = list.findIndex((r) => r.id === record.id);
    const nextList = idx >= 0 ? list.map((r, i) => (i === idx ? record : r)) : [...list, record];
    this.emit({ data: { ...this.state.data, [table]: nextList } as DatasetSnapshot });
    this.enqueueOp(table, record.id, 'upsert', record, record.updated_at);
  }

  softDeleteRecord(table: SyncTableName, id: string): void {
    const list = this.state.data[table] as AnySyncedRecord[];
    const now = new Date().toISOString();
    const nextList = list.map((r) => (r.id === id ? { ...r, is_deleted: true, updated_at: now } : r));
    this.emit({ data: { ...this.state.data, [table]: nextList } as DatasetSnapshot });
    this.enqueueOp(table, id, 'delete', undefined, now);
  }

  isDateLocked(entityId: string, date: string): boolean {
    const period = date.slice(0, 7);
    return this.state.data.month_closes.some(
      (mc) =>
        mc.entity_id === entityId &&
        mc.period_month === period &&
        mc.status === 'closed' &&
        !mc.is_deleted,
    );
  }

  recordPayrollPayment(payload: PayrollPaymentRecord): void {
    this.writeRecord('payroll_payments', payload);
  }

  private enqueueOp(
    entity: SyncTableName,
    uuid: string,
    op: 'upsert' | 'delete',
    data: unknown,
    updated_at: string,
  ): void {
    const item: OutboxItem = {
      id: generateId(),
      entity,
      uuid,
      op,
      data: data as never,
      updated_at,
      status: 'pending',
    };
    this.emit({ outbox: [...this.state.outbox, item] });
  }

  markOutboxSyncing(ids: string[]): void {
    this.emit({
      outbox: this.state.outbox.map((o) => (ids.includes(o.id) ? { ...o, status: 'syncing' } : o)),
    });
  }

  removeOutboxItems(ids: string[]): void {
    this.emit({ outbox: this.state.outbox.filter((o) => !ids.includes(o.id)) });
  }

  rejectOutboxItems(rejections: { uuid: string; reason: string }[]): void {
    this.emit({
      outbox: this.state.outbox.map((o) => {
        const match = rejections.find((r) => r.uuid === o.uuid);
        return match ? { ...o, status: 'rejected' as const, rejectReason: match.reason } : o;
      }),
    });
  }

  retryRejectedOp(opId: string): void {
    this.emit({
      outbox: this.state.outbox.map((o) =>
        o.id === opId ? { ...o, status: 'pending' as const, rejectReason: undefined } : o,
      ),
    });
  }

  discardRejectedOp(opId: string): void {
    this.emit({ outbox: this.state.outbox.filter((o) => o.id !== opId) });
  }

  applyChanges(changes: Partial<DatasetSnapshot>, newCursor: string | null): void {
    const nextData = { ...this.state.data };
    for (const table of SYNC_TABLES) {
      const incoming = changes[table];
      if (!incoming || incoming.length === 0) {
        continue;
      }
      const existing = nextData[table] as AnySyncedRecord[];
      const byId = new Map(existing.map((r) => [r.id, r]));
      for (const record of incoming as AnySyncedRecord[]) {
        byId.set(record.id, record);
      }
      nextData[table] = Array.from(byId.values()) as never;
    }
    this.emit({ data: nextData, cursor: newCursor });
  }

  clearAllLocal(): void {
    this.state = initialState();
    this.listeners.forEach((listener) => listener());
  }
}

export const localDb = new LocalDbStore();
