import { RESERVED_COLUMNS } from '@/features/notion/template';

const MAX_LENGTH = 20;

/** Why a habit can't be called this, or null when it can. */
export function habitNameProblem(name: string, existing: string[]): string | null {
  const trimmed = name.trim();
  if (trimmed === '') return '名前を入れてください。';
  if (trimmed.length > MAX_LENGTH) return `${MAX_LENGTH}文字までにしてください。`;
  const same = (other: string) => other.toLowerCase() === trimmed.toLowerCase();
  if (existing.some(same)) return '同じ名前の習慣があります。';
  // Each habit becomes a column if the journal moves to Notion.
  if (RESERVED_COLUMNS.some(same)) return 'この名前は使えません。別の名前にしてください。';
  return null;
}
