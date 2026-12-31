import type { PendingOp } from './types';

export type OutboxStatus = 'pending' | 'syncing' | 'rejected';

export interface OutboxItem extends PendingOp {
  status: OutboxStatus;
  rejectReason?: string;
}
