import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import {
  REFLECTION_FIELD_KEYS,
  type ReflectionFieldKey,
  type ReflectionFields,
  type WeeklyReflection,
} from './weekly-reflection';

/** What the user has typed (or accepted from AI) but not saved yet. */
export type ReflectionDraft = {
  /** Only fields that were touched; the rest still show what is saved. */
  fields: Partial<ReflectionFields>;
  summary: string;
};

const EMPTY_DRAFT: ReflectionDraft = { fields: {}, summary: '' };

const storageKey = (weekStart: string) => `nikki.reflection-draft.${weekStart}`;

export function parseDraft(raw: string | null): ReflectionDraft {
  if (!raw) return EMPTY_DRAFT;
  try {
    const value = JSON.parse(raw) as { fields?: Record<string, unknown>; summary?: unknown };
    const fields: Partial<ReflectionFields> = {};
    for (const key of REFLECTION_FIELD_KEYS) {
      const text = value.fields?.[key];
      if (typeof text === 'string') fields[key] = text;
    }
    return { fields, summary: typeof value.summary === 'string' ? value.summary : '' };
  } catch {
    return EMPTY_DRAFT;
  }
}

/** The fields whose text really differs from what is saved. */
export function changedFields(
  draft: ReflectionDraft,
  saved: WeeklyReflection,
): Partial<ReflectionFields> {
  const changed: Partial<ReflectionFields> = {};
  for (const key of REFLECTION_FIELD_KEYS) {
    const text = draft.fields[key];
    if (text !== undefined && text.trim() !== saved[key].trim()) changed[key] = text.trim();
  }
  return changed;
}

/**
 * A week's unsaved text. Kept on the device as it is typed, so leaving the
 * screen or the app in the middle of a reflection loses nothing.
 */
export function useReflectionDraft(weekStart: string) {
  const [draft, setDraft] = useState<ReflectionDraft | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey(weekStart))
      .then(parseDraft, () => EMPTY_DRAFT)
      .then((stored) => {
        if (active) setDraft((typed) => typed ?? stored);
      });
    return () => {
      active = false;
    };
  }, [weekStart]);

  const update = useCallback(
    (next: ReflectionDraft) => {
      setDraft(next);
      const empty = Object.keys(next.fields).length === 0 && next.summary === '';
      void (empty
        ? AsyncStorage.removeItem(storageKey(weekStart))
        : AsyncStorage.setItem(storageKey(weekStart), JSON.stringify(next)));
    },
    [weekStart],
  );

  const current = draft ?? EMPTY_DRAFT;
  return {
    loaded: draft !== null,
    draft: current,
    setField: (key: ReflectionFieldKey, text: string) =>
      update({ ...current, fields: { ...current.fields, [key]: text } }),
    setSummary: (summary: string) => update({ ...current, summary }),
    replace: update,
    clear: () => update(EMPTY_DRAFT),
  };
}
