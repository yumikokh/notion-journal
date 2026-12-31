import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'nikki.auto_summary';

export type AutoSummarySettings = {
  enabled: boolean;
  /** "HH:MM" */
  time: string;
  /** The day it was turned on (`YYYY-MM-DD`). Days before it are left alone. */
  since: string | null;
};

export const DEFAULT_AUTO_SUMMARY: AutoSummarySettings = {
  enabled: false,
  time: '23:00',
  since: null,
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function loadAutoSummarySettings(): Promise<AutoSummarySettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const stored = (raw ? JSON.parse(raw) : {}) as Partial<AutoSummarySettings>;
    return {
      enabled: stored.enabled === true,
      time: TIME.test(stored.time ?? '') ? stored.time! : DEFAULT_AUTO_SUMMARY.time,
      since: DATE.test(stored.since ?? '') ? stored.since! : null,
    };
  } catch {
    return DEFAULT_AUTO_SUMMARY;
  }
}

export async function saveAutoSummarySettings(settings: AutoSummarySettings): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}
