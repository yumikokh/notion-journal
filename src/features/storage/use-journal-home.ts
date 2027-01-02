import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { habitKey, habitsOf, type HabitDef } from '@/features/notion/mapping-config';
import { useNotionCredentials, useNotionMapping } from '@/features/notion/use-notion-connection';
import { queryKeys } from '@/lib/query-keys';

import { openDeviceStore } from './device-db';
import {
  loadJournalHome,
  peekJournalHome,
  subscribeJournalHome,
  type JournalHome,
} from './home';
import { featuresOf, type JournalFeatures } from './journal-features';

/** Where the journal lives; undefined while it is being read. */
export function useJournalHome(): JournalHome | undefined {
  useEffect(() => {
    void loadJournalHome();
  }, []);
  return useSyncExternalStore(subscribeJournalHome, peekJournalHome);
}

export function useJournalFeatures(): JournalFeatures {
  const home = useJournalHome();
  const mapping = useNotionMapping();
  return useMemo(() => featuresOf(home, mapping), [home, mapping]);
}

/** Names of the habits tracked on this device. */
export function useDeviceHabits(): string[] {
  const home = useJournalHome();
  const query = useQuery({
    queryKey: queryKeys.deviceHabits,
    queryFn: async () => (await openDeviceStore()).readHabits(),
    enabled: home === 'device',
  });
  return query.data ?? NO_HABITS;
}

const NO_HABITS: string[] = [];

/** Habits the user tracks — empty when there are none to show. */
export function useHabits(): HabitDef[] {
  const home = useJournalHome();
  const mapping = useNotionMapping();
  const deviceHabits = useDeviceHabits();
  return useMemo(
    () =>
      home === 'device'
        ? deviceHabits.map((name) => ({ key: habitKey(name), name }))
        : habitsOf(mapping?.daily ?? null),
    [home, mapping, deviceHabits],
  );
}

export type SetupState = 'loading' | 'connect' | 'choose-database' | 'ready';

/** How far this device has been set up; drives onboarding vs. the app. */
export function useSetupState(): SetupState {
  const home = useJournalHome();
  const credentials = useNotionCredentials();
  const mapping = useNotionMapping();
  if (home === 'device') return 'ready';
  if (home === undefined || credentials === undefined || mapping === undefined) return 'loading';
  if (credentials === null) return 'connect';
  return mapping.daily ? 'ready' : 'choose-database';
}
