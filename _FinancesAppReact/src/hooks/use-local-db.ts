import { useMemo, useState } from 'react';

import { createStarterWorkspaceData } from '@/shared/seedData';
import type { DatasetSnapshot } from '@/shared/types';

const DEMO_OWNER_ID = 'demo-owner';
const DEMO_OWNER_EMAIL = 'demo@example.com';
const DEMO_OWNER_NAME = 'Demo User';
const DEMO_DEVICE_ID = 'demo-device';

export interface LocalDb {
  data: DatasetSnapshot;
  activeEntityId: string;
  setActiveEntity: (entityId: string) => void;
}

/**
 * Stand-in for the SQLite-backed local data layer. Returns seed data so
 * screens can be built/tested before the real `expo-sqlite` persistence
 * layer and sync engine are wired up.
 */
export function useLocalDb(): LocalDb {
  const data = useMemo(
    () => createStarterWorkspaceData(DEMO_OWNER_ID, DEMO_OWNER_EMAIL, DEMO_OWNER_NAME, DEMO_DEVICE_ID),
    [],
  );
  const [activeEntityId, setActiveEntity] = useState<string>('all');

  return { data, activeEntityId, setActiveEntity };
}
