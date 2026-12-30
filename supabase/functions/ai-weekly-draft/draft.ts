// Request validation, prompt assembly and response parsing for
// `ai-weekly-draft`. Kept free of Deno APIs so it can be tested on its own.

export type Entry = {
  date: string;
  feeling: string | null;
  habits: string[];
  diary: string;
  body: string;
};

export type DraftRequest = {
  weekStart: string;
  weekEnd: string;
  entries: Entry[];
  calendarContext: string;
};

export type Draft = {
  summary: string;
  good: string[];
  problem: string[];
  tryNext: string[];
  nextGoal: string[];
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ENTRIES = 7;
// A long day of writing, with room to spare. Caps what one call can cost.
const MAX_TEXT = 12_000;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_TEXT) : '';
}

function readEntry(value: unknown): Entry | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.date !== 'string' || !DATE_RE.test(raw.date)) return null;
  return {
    date: raw.date,
    feeling: text(raw.feeling) || null,
    habits: Array.isArray(raw.habits) ? raw.habits.map(text).filter(Boolean) : [],
    diary: text(raw.diary),
    body: text(raw.body),
  };
}

export function readRequest(value: unknown): DraftRequest | { error: string } {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const { weekStart, weekEnd } = raw;
  if (typeof weekStart !== 'string' || !DATE_RE.test(weekStart)) {
    return { error: 'weekStart (YYYY-MM-DD) is required' };
  }
  if (typeof weekEnd !== 'string' || !DATE_RE.test(weekEnd)) {
    return { error: 'weekEnd (YYYY-MM-DD) is required' };
  }
  if (weekStart > weekEnd) return { error: 'weekStart must be <= weekEnd' };
  if (!Array.isArray(raw.entries)) return { error: 'entries is required' };

  const entries = raw.entries
    .map(readEntry)
    .filter((entry): entry is Entry => entry !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, MAX_ENTRIES);
  if (entries.length === 0) return { error: 'entries is empty' };
  return { weekStart, weekEnd, entries, calendarContext: text(raw.calendarContext) };
}

export function buildPromptBody(input: DraftRequest): string {
  const days = input.entries.map((entry) => {
    const lines = [`## ${entry.date}`];
    if (entry.feeling) lines.push(`- 気分: ${entry.feeling}`);
    if (entry.habits.length > 0) lines.push(`- 習慣: ${entry.habits.join(', ')}`);
    if (entry.diary) lines.push(`- 日記: ${entry.diary}`);
    if (entry.body) lines.push(`\n${entry.body}`);
    return lines.join('\n');
  });
  const sections = [
    `# 対象期間\n${input.weekStart} 〜 ${input.weekEnd}`,
    `# デイリージャーナル (${input.entries.length}日分)\n\n${days.join('\n\n---\n\n')}`,
  ];
  if (input.calendarContext) sections.push(`# カレンダーの予定\n\n${input.calendarContext}`);
  return sections.join('\n\n');
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** Read the model's JSON, tolerating a code fence it was told not to add. */
export function parseDraft(output: string): Draft | null {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(output.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const { summary, good, problem, tryNext, nextGoal } = raw;
  if (typeof summary !== 'string' || summary.trim() === '') return null;
  if (!isStringArray(good) || !isStringArray(problem)) return null;
  if (!isStringArray(tryNext) || !isStringArray(nextGoal)) return null;
  return { summary: summary.trim(), good, problem, tryNext, nextGoal };
}
