import { useSyncExternalStore } from 'react';
import { localDb, type LocalDbSnapshot } from '../db/localDb';

export function useLocalDb(): LocalDbSnapshot {
  return useSyncExternalStore(
    (callback) => localDb.subscribe(callback),
    () => localDb.getSnapshot(),
  );
}
