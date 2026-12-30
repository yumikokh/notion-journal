/**
 * The optional backend. Notion is reached directly from the device (see
 * features/notion/session.ts); Supabase Edge Functions only do what needs a
 * secret the app can't carry: AI calls, the Google connection, and the
 * client-secret step of Notion's sign-in. The journal works without any of
 * it, and features that need it hide when it isn't configured.
 */

import 'react-native-url-polyfill/auto';

import { FunctionsHttpError, createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getSupabaseEnv, isSupabaseEnvConfigured } from './env';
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
 * Give the client an anonymous session so the server can tell one person's
 * Google connection from another's. Never throws — nothing in the journal
 * depends on it. Concurrent calls share one round trip.
 */
let signInPromise: Promise<void> | null = null;

export async function ensureSignedIn(): Promise<void> {
  if (!isSupabaseEnvConfigured()) return;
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

// --- AI ---------------------------------------------------------------------

export function invokeAiStructure(payload: {
  bodyText: string;
  systemPrompt?: string;
  /** That day's calendar events, pre-formatted as a markdown list. */
  calendarContext?: string;
}) {
  return invoke<{ diary: unknown }>('ai-structure', payload);
}

/** One day of the week being reflected on. */
export type WeeklyDraftEntry = {
  date: string;
  feeling: string | null;
  habits: string[];
  diary: string;
  body: string;
};

/**
 * Draft a weekly reflection. The app sends the week's entries itself, so
 * the server neither needs nor gets access to the user's Notion.
 */
export function invokeAiWeeklyDraft(payload: {
  weekStart: string;
  weekEnd: string;
  entries: WeeklyDraftEntry[];
  calendarContext?: string;
}) {
  return invoke<unknown>('ai-weekly-draft', payload);
}

// --- Notion sign-in ---------------------------------------------------------

export type NotionOAuthToken = {
  accessToken: string;
  refreshToken: string | null;
  workspaceName: string | null;
};

/** Trade a sign-in code (or a refresh token) for an access token. */
export function invokeNotionOAuthToken(
  payload: { code: string; redirectUri: string } | { refreshToken: string },
) {
  return invoke<NotionOAuthToken>('notion-oauth-exchange', payload);
}

// --- Google Calendar --------------------------------------------------------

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
