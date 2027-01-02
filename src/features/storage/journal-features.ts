import type { NotionMapping } from '@/features/notion/mapping-config';
import {
  REFLECTION_FIELD_KEYS,
  mappedFields,
  type ReflectionFieldKey,
} from '@/features/reflect/weekly-reflection';

import type { JournalHome } from './home';

/** What this journal can hold. Whatever it can't isn't shown in the app. */
export type JournalFeatures = {
  feelings: boolean;
  diary: boolean;
  /** Reflection fields in display order; null = no weekly reflections at all. */
  reflectionFields: ReflectionFieldKey[] | null;
};

export function featuresOf(
  home: JournalHome | undefined,
  mapping: NotionMapping | undefined,
): JournalFeatures {
  if (home === 'device') {
    return { feelings: true, diary: true, reflectionFields: [...REFLECTION_FIELD_KEYS] };
  }
  return {
    feelings: Boolean(mapping?.daily?.properties.feeling),
    diary: Boolean(mapping?.daily?.properties.diary),
    reflectionFields: mapping?.reflection ? mappedFields(mapping.reflection) : null,
  };
}
