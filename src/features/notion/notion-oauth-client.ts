import { AuthRequest, ResponseType } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

import { getNotionOAuthClientId, getNotionOAuthRedirectUri } from '@/lib/env';

const NOTION_AUTH_ENDPOINT = 'https://api.notion.com/v1/oauth/authorize';
/**
 * Custom-scheme callback the in-app browser closes on.
 *
 * Notion only accepts HTTPS redirect URIs, so the real redirect_uri points
 * at `notion-oauth-redirect` which 302s here. `WebBrowser.openAuthSessionAsync`
 * uses the scheme of this URL to know when to dismiss the auth session.
 */
const APP_CALLBACK = 'notion-journal://notion-oauth';

export class NotionOAuthCancelledError extends Error {
  constructor() {
    super('Notion OAuth cancelled by user');
    this.name = 'NotionOAuthCancelledError';
  }
}

export type NotionOAuthResult = {
  code: string;
  /** The redirect_uri Notion saw; must be echoed on token exchange. */
  redirectUri: string;
};

/**
 * Drive a Notion OAuth flow and return the authorization code. Notion does
 * not support PKCE, so the caller trades the code for a token through
 * `notion-oauth-exchange`, which holds the client secret and nothing else:
 * the token comes straight back to this device and is not kept there.
 */
export async function runNotionOAuthFlow(): Promise<NotionOAuthResult> {
  const clientId = getNotionOAuthClientId();
  const redirectUri = getNotionOAuthRedirectUri();

  const request = new AuthRequest({
    clientId,
    redirectUri,
    scopes: [],
    responseType: ResponseType.Code,
    usePKCE: false,
    // Notion requires `owner=user` on the authorize URL.
    extraParams: { owner: 'user' },
  });

  const authUrl = await request.makeAuthUrlAsync({
    authorizationEndpoint: NOTION_AUTH_ENDPOINT,
  });

  const result = await WebBrowser.openAuthSessionAsync(authUrl, APP_CALLBACK);

  if (result.type === 'cancel' || result.type === 'dismiss') {
    throw new NotionOAuthCancelledError();
  }
  if (result.type !== 'success' || !result.url) {
    throw new Error(`Notion OAuth failed (${result.type})`);
  }

  const { code } = parseNotionOAuthCallback(result.url, request.state);

  return { code, redirectUri };
}

/**
 * Pure helper for the callback URL → code extraction so it can be
 * tested without spinning up a WebBrowser. Throws on any error path:
 * upstream `error` param, state mismatch (CSRF), or missing code.
 */
export function parseNotionOAuthCallback(
  callbackUrl: string,
  expectedState: string,
): { code: string } {
  const url = new URL(callbackUrl);
  const error = url.searchParams.get('error');
  if (error) {
    throw new Error(`Notion OAuth error: ${error}`);
  }
  const state = url.searchParams.get('state');
  if (state !== expectedState) {
    throw new Error('OAuth state mismatch (possible CSRF)');
  }
  const code = url.searchParams.get('code');
  if (!code) {
    throw new Error('OAuth callback missing code');
  }
  return { code };
}
