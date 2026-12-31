import { localDb } from '../db/localDb';
import type { SyncRequestBody, SyncResponseBody } from '../shared/types';

export interface SyncExecutionResult {
  message: string;
  pushedCount: number;
  rejectedCount: number;
}

export async function runSyncCycle(options: {
  token: string | null;
  forceFullRestore?: boolean;
}): Promise<SyncExecutionResult> {
  const { token, forceFullRestore } = options;
  if (!token) {
    return { message: 'Not signed in.', pushedCount: 0, rejectedCount: 0 };
  }

  const snapshot = localDb.getSnapshot();
  const pendingOps = snapshot.outbox.filter((o) => o.status === 'pending');
  const opIds = pendingOps.map((o) => o.id);

  if (opIds.length > 0) {
    localDb.markOutboxSyncing(opIds);
  }

  const body: SyncRequestBody = {
    cursor: forceFullRestore ? null : snapshot.cursor,
    ops: pendingOps.map((o) => ({
      entity: o.entity,
      uuid: o.uuid,
      op: o.op,
      data: o.data,
      updated_at: o.updated_at,
    })),
  };

  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    return { message: 'Sync failed. Will retry shortly.', pushedCount: 0, rejectedCount: 0 };
  }

  const data = (await res.json()) as SyncResponseBody;

  localDb.applyChanges(data.changes, data.new_cursor);

  const rejectedUuids = new Set(data.rejected.map((r) => r.uuid));
  const acceptedIds = pendingOps.filter((o) => !rejectedUuids.has(o.uuid)).map((o) => o.id);
  if (acceptedIds.length > 0) {
    localDb.removeOutboxItems(acceptedIds);
  }
  if (data.rejected.length > 0) {
    localDb.rejectOutboxItems(data.rejected);
  }

  const pushedCount = acceptedIds.length;
  const rejectedCount = data.rejected.length;
  const message =
    rejectedCount > 0
      ? `Synced ${pushedCount} change${pushedCount === 1 ? '' : 's'}, ${rejectedCount} need review.`
      : pushedCount > 0
        ? `Synced ${pushedCount} change${pushedCount === 1 ? '' : 's'}.`
        : 'Up to date.';

  return { message, pushedCount, rejectedCount };
}
