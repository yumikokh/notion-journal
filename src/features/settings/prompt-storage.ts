import { StoredValue } from '@/lib/stored-value';

/**
 * The user's own instructions for summarizing a day. Stored locally only.
 * `null` means "use the default in `features/journal/summarize-day.ts`".
 */
export const customPrompt = new StoredValue<string | null>('notion-journal.ai_prompt', (raw) =>
  raw && raw.trim() !== '' ? raw : null,
);

export const loadCustomPrompt = customPrompt.load;

/** Saving nothing goes back to the default. */
export function saveCustomPrompt(text: string): Promise<void> {
  return customPrompt.save(text.trim() === '' ? null : text);
}
