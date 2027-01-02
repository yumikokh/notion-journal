import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Calendar display preferences, organized as switchable "view modes"
 * (表示モード). Switching what the calendar shows is a frequent one-tap
 * action; customizing the modes — their contents, names, and how many
 * exist (1〜MAX_MODES) — is an occasional edit. The mode sheet separates
 * the two.
 *
 * Each mode controls:
 *   - showCover: Notion page cover as the cell background
 *   - showDiary: small diary-text snippet inside the cell
 *   - showMark:  the feeling (or the page's icon when there is none), in
 *                front of the diary text, or by itself without one
 *   - habits:    habit icons beside the date — 'all' shows every checked
 *                habit, a list shows only those names, [] shows none
 */

const KEY = 'notion-journal.calendar_prefs';
/** Saved along with the modes; see `withHabitsInDefault`. */
const VERSION = 2;

export const MAX_MODES = 5;

export type HabitSelection = 'all' | string[];

export type CalendarViewMode = {
  label: string;
  showCover: boolean;
  showDiary: boolean;
  showMark: boolean;
  habits: HabitSelection;
};

export type CalendarPrefs = {
  modes: CalendarViewMode[];
  activeMode: number;
};

/** Contents a brand-new user-added mode starts from. */
export const NEW_MODE_TEMPLATE: CalendarViewMode = {
  label: '',
  showCover: true,
  showDiary: false,
  showMark: true,
  habits: [],
};

export const DEFAULT_PREFS: CalendarPrefs = {
  modes: [
    { label: '写真', showCover: true, showDiary: false, showMark: false, habits: [] },
    { label: 'きろく', showCover: false, showDiary: true, showMark: true, habits: 'all' },
    { label: '習慣', showCover: false, showDiary: false, showMark: false, habits: 'all' },
  ],
  activeMode: 0,
};

export function activeViewMode(prefs: CalendarPrefs): CalendarViewMode {
  return prefs.modes[prefs.activeMode] ?? prefs.modes[0];
}

/** What a mode is called until it has a name. */
export const defaultLabel = (index: number) => `モード${index + 1}`;

/** Append a new mode (up to MAX_MODES) and make it active. */
export function addMode(prefs: CalendarPrefs): CalendarPrefs {
  if (prefs.modes.length >= MAX_MODES) return prefs;
  const label = defaultLabel(prefs.modes.length);
  return {
    modes: [...prefs.modes, { ...NEW_MODE_TEMPLATE, label }],
    activeMode: prefs.modes.length,
  };
}

/** Remove a mode (the last one can't be removed) and keep a valid active index. */
export function removeMode(prefs: CalendarPrefs, index: number): CalendarPrefs {
  if (prefs.modes.length <= 1 || index < 0 || index >= prefs.modes.length) return prefs;
  const modes = prefs.modes.filter((_, i) => i !== index);
  const activeMode =
    prefs.activeMode > index
      ? prefs.activeMode - 1
      : Math.min(prefs.activeMode, modes.length - 1);
  return { modes, activeMode };
}

export function renameMode(prefs: CalendarPrefs, index: number, label: string): CalendarPrefs {
  if (index < 0 || index >= prefs.modes.length) return prefs;
  return {
    ...prefs,
    modes: prefs.modes.map((m, i) => (i === index ? { ...m, label } : m)),
  };
}

/**
 * Show or hide one habit. Showing each of them is the same as "all", which
 * also takes in the ones that are added later.
 */
export function toggleHabit(
  selection: HabitSelection,
  key: string,
  everyKey: string[],
): HabitSelection {
  const shown = selection === 'all' ? everyKey : selection;
  const next = shown.includes(key) ? shown.filter((k) => k !== key) : [...shown, key];
  return everyKey.every((k) => next.includes(k)) ? 'all' : next;
}

function parseHabits(value: unknown): HabitSelection | null {
  if (value === 'all') return 'all';
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === 'string');
  }
  return null;
}

function parseMode(value: unknown, index: number): CalendarViewMode {
  const fallback = DEFAULT_PREFS.modes[index] ?? {
    ...NEW_MODE_TEMPLATE,
    label: defaultLabel(index),
  };
  if (typeof value !== 'object' || value === null) return fallback;
  const obj = value as Record<string, unknown>;
  return {
    label: typeof obj.label === 'string' && obj.label.trim() !== '' ? obj.label : fallback.label,
    showCover: typeof obj.showCover === 'boolean' ? obj.showCover : fallback.showCover,
    showDiary: typeof obj.showDiary === 'boolean' ? obj.showDiary : fallback.showDiary,
    showMark: typeof obj.showMark === 'boolean' ? obj.showMark : fallback.showMark,
    habits: parseHabits(obj.habits) ?? fallback.habits,
  };
}

/**
 * The second mode left out the habits while they took height from the diary.
 * Whoever never changed it gets today's version of it, once.
 */
function withHabitsInDefault(mode: CalendarViewMode): CalendarViewMode {
  const untouched =
    mode.label === 'きろく' &&
    !mode.showCover &&
    mode.showDiary &&
    mode.showMark &&
    mode.habits.length === 0;
  return untouched ? { ...mode, habits: 'all' } : mode;
}

function parse(raw: string | null): CalendarPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const obj = JSON.parse(raw) as { modes?: unknown; activeMode?: unknown; version?: unknown };
    // Data from the pre-modes schema (flat showCover/showDiary/habitOverlay)
    // simply falls back to the defaults — no migration for a personal app.
    const rawModes: unknown = obj.modes;
    if (!Array.isArray(rawModes) || rawModes.length === 0) return DEFAULT_PREFS;
    const saved = rawModes.slice(0, MAX_MODES).map((m, i) => parseMode(m, i));
    const modes = obj.version === VERSION ? saved : saved.map(withHabitsInDefault);
    const activeRaw = typeof obj.activeMode === 'number' ? obj.activeMode : 0;
    const activeMode = Math.max(0, Math.min(modes.length - 1, Math.trunc(activeRaw)));
    return { modes, activeMode };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function loadCalendarPrefs(): Promise<CalendarPrefs> {
  try {
    return parse(await AsyncStorage.getItem(KEY));
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveCalendarPrefs(prefs: CalendarPrefs): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...prefs, version: VERSION }));
}
