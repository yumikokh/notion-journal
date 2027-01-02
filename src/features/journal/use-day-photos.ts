import { useQuery } from '@tanstack/react-query';
import { addListener, presentPermissionsPicker, usePermissions } from 'expo-media-library';
import { useEffect } from 'react';

import { queryKeys } from '@/lib/query-keys';

import { findDayPhotos, type DayPhoto } from './day-photos';

export type DayPhotos = {
  photos: DayPhoto[];
  /** Set while the user hasn't been asked for access yet. */
  ask?: () => void;
  /** Set when the user let the app see some photos only: adds to those. */
  addMore?: () => void;
};

/** The day's photos to suggest, as far as the user lets the app see them. */
export function useDayPhotos(date: string): DayPhotos {
  const [permission, request] = usePermissions();
  const allowed = permission?.granted ?? false;
  const { data, refetch } = useQuery({
    queryKey: queryKeys.dayPhotos(date),
    queryFn: () => findDayPhotos(date),
    enabled: allowed,
  });

  // New photos, and another choice of what the app may see.
  useEffect(() => {
    if (!allowed) return;
    const subscription = addListener(() => void refetch());
    return () => subscription.remove();
  }, [allowed, refetch]);

  return {
    photos: (allowed && data) || [],
    ask: permission?.status === 'undetermined' ? () => void request() : undefined,
    addMore:
      allowed && permission?.accessPrivileges === 'limited'
        ? () => void presentPermissionsPicker(['photo'])
        : undefined,
  };
}
