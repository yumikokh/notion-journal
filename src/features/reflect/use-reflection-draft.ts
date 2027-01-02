import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';

import { EMPTY_FIELDS, REFLECTION_FIELD_KEYS, type ReflectionFields } from './weekly-reflection';

export function parseDraft(raw: string | null): ReflectionFields {
  const fields = { ...EMPTY_FIELDS };
  try {
    const value = JSON.parse(raw ?? '{}') as { fields?: Record<string, unknown> };
    for (const key of REFLECTION_FIELD_KEYS) {
      const text = value.fields?.[key];
      if (typeof text === 'string') fields[key] = text;
    }
  } catch {
    // Nothing can be recovered from it.
  }
  return fields;
}

/**
 * Weeks used to be reflected on in a form, which kept what was typed until it
 * was saved. Nothing is typed any more, but what was isn't thrown away.
 */
export function useLeftoverDraft(weekStart: string): ReflectionFields {
  const query = useQuery({
    queryKey: queryKeys.reflectionDraft(weekStart),
    queryFn: async () =>
      parseDraft(await AsyncStorage.getItem(`nikki.reflection-draft.${weekStart}`)),
    staleTime: Infinity,
  });
  return query.data ?? EMPTY_FIELDS;
}
