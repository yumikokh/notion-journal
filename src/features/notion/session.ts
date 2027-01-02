/**
 * The live connection to the user's Notion: their credentials, a client
 * built from them, and their mapping. Everything that talks to Notion
 * starts here.
 */

import { invokeNotionOAuthToken } from '@/lib/supabase';

import { NotionClient } from './client';
import { forgetKnownPages } from './journal-api';
import {
  clearNotionMapping,
  loadNotionMapping,
  type DailyMapping,
  type ReflectionMapping,
} from './mapping-config';
import {
  clearCredentials,
  loadCredentials,
  saveCredentials,
  type NotionCredentials,
} from './token-store';
import { fetchWorkspaceName } from './workspace-api';

/** Not signed in to Notion, or the needed database hasn't been chosen. */
export class NotionNotReadyError extends Error {
  constructor(readonly missing: 'connection' | 'daily' | 'reflection') {
    super(
      missing === 'reflection'
        ? 'ふりかえりのデータベースが選ばれていません'
        : `Notion is not ready: no ${missing}`,
    );
    this.name = 'NotionNotReadyError';
  }
}

/** Renew an OAuth token. Pasted integration tokens don't expire. */
async function renewToken(): Promise<string | null> {
  const credentials = await loadCredentials();
  if (!credentials?.refreshToken) return null;
  try {
    const renewed = await invokeNotionOAuthToken({ refreshToken: credentials.refreshToken });
    await saveCredentials({
      ...credentials,
      accessToken: renewed.accessToken,
      refreshToken: renewed.refreshToken ?? credentials.refreshToken,
    });
    return renewed.accessToken;
  } catch {
    // The original 401 is what the user needs to hear about.
    return null;
  }
}

export async function getNotionClient(): Promise<NotionClient> {
  const credentials = await loadCredentials();
  if (!credentials) throw new NotionNotReadyError('connection');
  return new NotionClient({ token: credentials.accessToken, onUnauthorized: renewToken });
}

export async function withDaily<T>(
  run: (client: NotionClient, daily: DailyMapping) => Promise<T>,
): Promise<T> {
  const [client, mapping] = await Promise.all([getNotionClient(), loadNotionMapping()]);
  if (!mapping.daily) throw new NotionNotReadyError('daily');
  return run(client, mapping.daily);
}

export async function withReflection<T>(
  run: (client: NotionClient, reflection: ReflectionMapping) => Promise<T>,
): Promise<T> {
  const [client, mapping] = await Promise.all([getNotionClient(), loadNotionMapping()]);
  if (!mapping.reflection) throw new NotionNotReadyError('reflection');
  return run(client, mapping.reflection);
}

/** Verify a pasted integration token against Notion, then keep it. */
export async function connectWithToken(token: string): Promise<NotionCredentials> {
  const accessToken = token.trim();
  const workspaceName = await fetchWorkspaceName(new NotionClient({ token: accessToken }));
  return store({ authType: 'internal', accessToken, refreshToken: null, workspaceName });
}

/** Finish a Notion sign-in: trade the code for a token kept on this device. */
export async function connectWithOAuthCode(args: {
  code: string;
  redirectUri: string;
}): Promise<NotionCredentials> {
  const granted = await invokeNotionOAuthToken(args);
  return store({
    authType: 'oauth',
    accessToken: granted.accessToken,
    refreshToken: granted.refreshToken,
    workspaceName: granted.workspaceName,
  });
}

async function store(
  credentials: Omit<NotionCredentials, 'connectedAt'>,
): Promise<NotionCredentials> {
  const complete = { ...credentials, connectedAt: new Date().toISOString() };
  const previous = await loadCredentials();
  forgetKnownPages();
  // The databases chosen in one workspace don't exist in another.
  if (previous && previous.workspaceName !== complete.workspaceName) await clearNotionMapping();
  await saveCredentials(complete);
  return complete;
}

/** Forget the credentials and the databases chosen with them. */
export async function disconnectNotion(): Promise<void> {
  forgetKnownPages();
  await clearCredentials();
  await clearNotionMapping();
}
