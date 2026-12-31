import { localDb } from '../db/localDb.ts';
import type { SyncRequestBody, SyncResponseBody } from '../shared/types.ts';

export interface SyncExecutionResult {
  status: 'synced' | 'offline' | 'unauthenticated' | 'error';
  cursor: number | null;
  pushed: number;
  accepted: number;
  rejectedCount: number;
  pulledCount: number;
  isFullRestore: boolean;
  message: string;
}

export async function runSyncCycle(params: {
  token: string | null;
  simulateOffline: boolean;
  forceFullRestore?: boolean;
}): Promise<SyncExecutionResult> {
  await localDb.init();

  if (params.simulateOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return {
      status: 'offline',
      cursor: localDb.getSnapshot().cursor,
      pushed: 0,
      accepted: 0,
      rejectedCount: localDb.getSnapshot().outbox.filter((o) => o.status === 'rejected').length,
      pulledCount: 0,
      isFullRestore: false,
      message: 'Offline — changes stay queued locally.',
    };
  }

  if (!params.token) {
    return {
      status: 'unauthenticated',
      cursor: localDb.getSnapshot().cursor,
      pushed: 0,
      accepted: 0,
      rejectedCount: 0,
      pulledCount: 0,
      isFullRestore: false,
      message: 'Local-only mode. Sign in to sync.',
    };
  }

  if (params.forceFullRestore) {
    await localDb.resetCursorForFullRestore();
  }

  const snap = localDb.getSnapshot();
  const pendingOps = snap.outbox.filter((op) => op.status === 'pending');
  const opIds = pendingOps.map((op) => op.op_id);

  const requestBody: SyncRequestBody = {
    cursor: params.forceFullRestore ? null : snap.cursor,
    device_id: snap.deviceId,
    ops: pendingOps.map((op) => ({
      op_id: op.op_id,
      table_name: op.table_name,
      record_id: op.record_id,
      operation: op.operation,
      payload: op.payload,
      base_updated_at: op.base_updated_at,
    })),
  };

  await localDb.markOutboxSyncing(opIds);

  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.token}`,
        'X-Device-Id': snap.deviceId,
      },
      body: JSON.stringify(requestBody),
    });

    if (!res.ok) {
      await localDb.resetSyncingToPending(opIds);
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        status: 'error',
        cursor: snap.cursor,
        pushed: pendingOps.length,
        accepted: 0,
        rejectedCount: snap.outbox.filter((o) => o.status === 'rejected').length,
        pulledCount: 0,
        isFullRestore: false,
        message: errData.error || `Sync failed (${res.status}).`,
      };
    }

    const body = (await res.json()) as SyncResponseBody;

    await localDb.applySyncResult({
      cursor: body.cursor,
      serverTime: body.server_time,
      isFullRestore: body.is_full_restore,
      acceptedOpIds: body.accepted_op_ids,
      rejected: body.rejected,
      changes: body.changes,
    });

    const pulledCount = Object.values(body.changes).reduce(
      (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
      0
    );

    const totalRejected = localDb.getSnapshot().outbox.filter((o) => o.status === 'rejected').length;

    return {
      status: 'synced',
      cursor: body.cursor,
      pushed: pendingOps.length,
      accepted: body.accepted_op_ids.length,
      rejectedCount: totalRejected,
      pulledCount,
      isFullRestore: body.is_full_restore,
      message: body.rejected.length
        ? `Synced with ${body.rejected.length} item${body.rejected.length === 1 ? '' : 's'} needing review.`
        : body.is_full_restore
          ? `Restored ${pulledCount} records from server.`
          : 'All books synced.',
    };
  } catch {
    await localDb.resetSyncingToPending(opIds);
    return {
      status: 'offline',
      cursor: snap.cursor,
      pushed: pendingOps.length,
      accepted: 0,
      rejectedCount: snap.outbox.filter((o) => o.status === 'rejected').length,
      pulledCount: 0,
      isFullRestore: false,
      message: 'Network unreachable — queued changes preserved locally.',
    };
  }
}
