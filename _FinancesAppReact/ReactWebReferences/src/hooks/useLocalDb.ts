import { useEffect, useSyncExternalStore } from 'react';
import { localDb, type LocalDbState } from '../db/localDb.ts';

export function useLocalDb(): LocalDbState {
  useEffect(() => {
    void localDb.init();
  }, []);

  return useSyncExternalStore(
    localDb.subscribe,
    localDb.getSnapshot,
    localDb.getSnapshot
  );
}
