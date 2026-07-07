import 'react-native-url-polyfill/auto';

import { FunctionsHttpError, createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { DataSourceSummary } from '@/features/notion/mapping-config';
import { loadNotionMapping, toServerConfig } from '@/features/notion/mapping-config';
import type { NotionPage } from '@/features/notion/types';

import { getSupabaseEnv } from './env';
import { secureSessionStorage } from './secure-session-storage';

let _client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (_client) return _client;
  const { url, anonKey } = getSupabaseEnv();
  _client = createClient(url, anonKey, {
    auth: {
      storage: secureSessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return _client;
}

/**
 * Ensure the Supabase client has a session (anonymous is enough — the JWT
 * just lets Edge Functions resolve a stable user id for per-user Notion
 * connections/mappings). Never throws: a failure here just leaves the app
 * running in legacy single-user mode (env-based Notion credentials), which
 * is why callers can fire-and-forget this on mount.
 *
 * Concurrent calls share the same in-flight promise so a burst of mounts
 * only triggers one `getSession`/`signInAnonymously` round trip.
 */
let signInPromise: Promise<void> | null = null;

export async function ensureSignedIn(): Promise<void> {
  if (signInPromise) return signInPromise;
  signInPromise = (async () => {
    try {
      const { data, error: getSessionError } = await getClient().auth.getSession();
      if (getSessionError) {
        console.warn(`ensureSignedIn: getSession failed: ${getSessionError.message}`);
        return;
      }
      if (data.session) return;
      const { error } = await getClient().auth.signInAnonymously();
      if (error) {
        console.warn(`ensureSignedIn: signInAnonymously failed: ${error.message}`);
      }
    } catch (err) {
      console.warn('ensureSignedIn: unexpected error', err);
    } finally {
      signInPromise = null;
    }
  })();
  return signInPromise;
}

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getClient().functions.invoke<T>(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      let detail: unknown = null;
      try {
        detail = await error.context.json();
      } catch {
        // body was not JSON
      }
      throw new Error(
        `${name} failed: ${detail != null ? JSON.stringify(detail) : error.message}`,
      );
    }
    throw new Error(`${name} failed: ${error.message}`);
  }
  if (data == null) throw new Error(`${name} returned null`);
  return data;
}

/**
 * Same as `invoke`, but attaches the user's Notion mapping (data source ids +
 * property names) as `body.config` when one is configured locally. Functions
 * that read/write Daily or Reflection pages need this; connection/schema
 * endpoints (oauth, data source listing) don't.
 */
async function invokeWithNotionConfig<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const mapping = await loadNotionMapping();
  const config = toServerConfig(mapping);
  return invoke<T>(name, config ? { ...body, config } : body);
}

export function invokeNotionTodayGet(payload: { date: string }) {
  return invokeWithNotionConfig<{ page: NotionPage | null; bodyMarkdown: string }>(
    'notion-today-get',
    payload,
  );
}

/**
 * Append one timestamped quick-capture line (`**HH:MM** text`) to the
 * daily page body, creating the page when the day has none yet. Returns
 * the body after the append so the client cache can be updated exactly.
 */
export function invokeNotionTodayAppend(payload: {
  date: string;
  timeLabel: string;
  text: string;
}) {
  return invokeWithNotionConfig<{ notionPageId: string; bodyMarkdown: string }>(
    'notion-today-append',
    payload,
  );
}

/**
 * `notion-today-save` is split into two paths:
 *   - properties present, bodyMarkdown undefined → property-only update
 *   - bodyMarkdown present, properties undefined → body-only replacement
 *   - both present → full update (used on create)
 */
export function invokeNotionTodaySave(payload: {
  notionPageId: string | null;
  date: string;
  properties?: Record<string, unknown>;
  bodyMarkdown?: string;
  /** Previous body for targeted update; preserves non-text blocks. */
  lastSyncedBody?: string;
}) {
  return invokeWithNotionConfig<{ notionPageId: string }>('notion-today-save', payload);
}

export function invokeAiStructure(payload: {
  bodyText: string;
  systemPrompt?: string;
  /** That day's calendar events, pre-formatted as a markdown list. */
  calendarContext?: string;
}) {
  return invoke<{ diary: unknown }>('ai-structure', payload);
}

export function invokeNotionCoverUpload(payload: {
  notionPageId: string;
  base64: string;
  mimeType: string;
  filename?: string;
}) {
  return invoke<{ fileUploadId: string }>('notion-cover-upload', payload);
}

export function invokeNotionCoverRemove(payload: { notionPageId: string }) {
  return invoke<{ ok: true }>('notion-cover-remove', payload);
}

/**
 * Notion's built-in `select` palette name (e.g. 'green', 'red'). The set is
 * fixed by Notion; mapped to theme colors in `features/notion/colors.ts`.
 */
export type NotionSelectColor =
  | 'default'
  | 'gray'
  | 'brown'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'red';

export type MonthEntryIcon =
  | { type: 'emoji'; emoji: string }
  | { type: 'external'; url: string };

export type MonthEntry = {
  pageId: string;
  date: string;
  feeling: string | null;
  /** Notion select color name; null when no feeling is set. */
  feelingColor: NotionSelectColor | null;
  /** Page icon set in Notion (emoji or URL); null when unset. */
  icon: MonthEntryIcon | null;
  /**
   * Habit checkbox state by property key (output/book/design/english/exercise).
   * Lower-case keys match the app's `HabitKey`; Notion property names are
   * mapped on the server side.
   */
  habits: Record<string, boolean>;
  /** Diary rich_text property contents. Used in the month list view. */
  diary: string;
  /** Page cover URL (Notion-hosted or external); null when unset. */
  coverUrl: string | null;
};

export function invokeNotionMonthGet(payload: { yearMonth: string }) {
  return invokeWithNotionConfig<{ entries: MonthEntry[] }>('notion-month-get', payload);
}

/**
 * Date of the earliest Daily entry (YYYY-MM-DD; null when the DB is empty).
 * Anchors the week/month pickers to the user's real journaling history
 * instead of an arbitrary rolling window.
 */
export function invokeNotionJournalRange() {
  return invokeWithNotionConfig<{ earliest: string | null }>('notion-journal-range', {});
}

export function invokeAiWeeklyAnalyze(payload: { weekStart: string; weekEnd: string }) {
  return invokeWithNotionConfig<unknown>('ai-weekly-analyze', payload);
}

/**
 * Read the weekly reflection (Notion "↩️ Reflection DB", Type=Weekly) for a
 * Monday→Sunday range. Returns the raw Notion page (or null); the caller maps
 * it via `notionPageToWeeklyReflection`.
 *
 * `bodyMarkdown` is the page body — the full saved AI analysis (#16). It is
 * optional so the client keeps working against an older deployment of
 * `notion-weekly-get` that doesn't return it yet; callers should fall back
 * with `?? ''`.
 */
export function invokeNotionWeeklyGet(payload: { weekStart: string; weekEnd: string }) {
  return invokeWithNotionConfig<{ page: NotionPage | null; bodyMarkdown?: string }>(
    'notion-weekly-get',
    payload,
  );
}

/**
 * List the Date property of every saved weekly reflection (Type=Weekly in
 * the Reflection DB). Dates may fall on any day inside their week; callers
 * normalize them to Monday keys. Backs the week picker's reflected marks.
 */
export function invokeNotionWeeklyList() {
  return invokeWithNotionConfig<{ dates: string[] }>('notion-weekly-list', {});
}

/**
 * Create or update a weekly reflection. On create the server sets
 * Name/Date/Type="Weekly"; on update only `properties` are touched.
 * When `bodyMarkdown` is supplied, the page body is replaced with it
 * (used to persist the full AI weekly analysis, #16).
 */
export function invokeNotionWeeklySave(payload: {
  notionPageId: string | null;
  date: string;
  name?: string;
  properties: Record<string, unknown>;
  bodyMarkdown?: string;
}) {
  return invokeWithNotionConfig<{ notionPageId: string }>('notion-weekly-save', payload);
}

export type GoogleOAuthStatus =
  | { connected: false }
  | { connected: true; scope: string; connectedAt: string };

export function invokeGoogleOAuthStatus() {
  return invoke<GoogleOAuthStatus>('google-oauth-status', {});
}

export function invokeGoogleOAuthExchange(payload: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}) {
  return invoke<{ ok: true; scope: string }>('google-oauth-exchange', payload);
}

export function invokeGoogleOAuthDisconnect() {
  return invoke<{ ok: true }>('google-oauth-disconnect', {});
}

export type CalendarEvent = {
  start: string;
  end: string;
  summary: string;
  description?: string;
  calendarId: string;
};

export function invokeGoogleCalendarList(payload: {
  /** ISO 8601 inclusive lower bound */
  timeMin: string;
  /** ISO 8601 exclusive upper bound */
  timeMax: string;
  calendarId?: string;
}) {
  return invoke<{ events: CalendarEvent[] }>('google-calendar-list', payload);
}

/**
 * How this user's Notion workspace is connected:
 *   - 'oauth'    — per-user OAuth grant (multi-user mode)
 *   - 'internal' — per-user Internal Integration token
 *   - 'env'      — legacy server-side NOTION_TOKEN (single-user fallback)
 */
export type NotionOAuthStatus =
  | { connected: false }
  | {
      connected: true;
      authType: 'oauth' | 'internal' | 'env';
      workspaceName?: string;
      connectedAt?: string;
    };

export function invokeNotionOAuthStatus() {
  return invoke<NotionOAuthStatus>('notion-oauth-status', {});
}

export function invokeNotionOAuthExchange(payload: { code: string; redirectUri: string }) {
  return invoke<{ ok: true; workspaceName?: string }>('notion-oauth-exchange', payload);
}

export function invokeNotionOAuthDisconnect() {
  return invoke<{ ok: true }>('notion-oauth-disconnect', {});
}

/** Store a per-user Notion Internal Integration token (OAuth alternative). */
export function invokeNotionTokenSet(payload: { token: string }) {
  return invoke<{ ok: true; workspaceName?: string }>('notion-token-set', payload);
}

export function invokeNotionDataSourceList() {
  return invoke<{ dataSources: { id: string; title: string }[] }>('notion-datasource-list', {});
}

export function invokeNotionDataSourceGet(payload: { dataSourceId: string }) {
  return invoke<DataSourceSummary>('notion-datasource-get', payload);
}
