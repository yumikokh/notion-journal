import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { invokeNotionOAuthToken } from '@/lib/supabase';
import { journalFixture } from '@/testing/journal-fixture';

import {
  EMPTY_MAPPING,
  loadNotionMapping,
  resetNotionMappingCache,
  saveNotionMapping,
} from './mapping-config';
import {
  NotionNotReadyError,
  connectWithOAuthCode,
  connectWithToken,
  disconnectNotion,
  getNotionClient,
  withDaily,
  withReflection,
} from './session';
import { allowReadingWhileLocked, loadCredentials, resetCredentialsCache } from './token-store';

const mockKeychain = new Map<string, string>();
/** Like the real one: when an item can be read is settled when it is first added. */
const mockAccessible = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'after first unlock',
  getItemAsync: async (key: string) => mockKeychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string, options?: { keychainAccessible?: string }) => {
    if (!mockKeychain.has(key)) {
      mockAccessible.set(key, options?.keychainAccessible ?? 'when unlocked');
    }
    mockKeychain.set(key, value);
  },
  deleteItemAsync: async (key: string) => void mockKeychain.delete(key),
}));
jest.mock('@/lib/supabase', () => ({ invokeNotionOAuthToken: jest.fn() }));
const exchange = jest.mocked(invokeNotionOAuthToken);

let fixture: ReturnType<typeof journalFixture>;
beforeEach(async () => {
  mockKeychain.clear();
  await AsyncStorage.clear();
  resetCredentialsCache();
  resetNotionMappingCache();
  exchange.mockReset();
  fixture = journalFixture();
  globalThis.fetch = fixture.notion.fetch;
});

const mapping = () => ({ daily: fixture.daily, reflection: fixture.reflection });

describe('connecting', () => {
  it('keeps a pasted token once Notion accepts it, and only in the Keychain', async () => {
    await connectWithToken('  secret-ok\n');
    resetCredentialsCache();
    expect(await loadCredentials()).toMatchObject({
      authType: 'internal',
      accessToken: 'secret-ok',
      workspaceName: 'テスト用ワークスペース',
    });
    expect(JSON.stringify(await AsyncStorage.getAllKeys())).not.toContain('credentials');
  });

  it('can make a token saved by an older version readable while the phone is locked', async () => {
    await connectWithToken('secret-ok');
    const [key] = mockKeychain.keys();
    expect(mockAccessible.get(key)).toBe('after first unlock');

    mockAccessible.set(key, 'when unlocked');
    await allowReadingWhileLocked();
    expect(mockAccessible.get(key)).toBe('after first unlock');
    resetCredentialsCache();
    expect(await loadCredentials()).toMatchObject({ accessToken: 'secret-ok' });
  });

  it('does not keep a token Notion refuses', async () => {
    await expect(connectWithToken('wrong')).rejects.toMatchObject({ status: 401 });
    expect(await loadCredentials()).toBeNull();
  });

  it('keeps the chosen databases when reconnecting to the same workspace', async () => {
    await connectWithToken('secret-ok');
    await saveNotionMapping(mapping());
    await connectWithToken('secret-ok');
    expect(await loadNotionMapping()).toEqual(mapping());
  });

  it('forgets them when it turns out to be another workspace', async () => {
    await connectWithToken('secret-ok');
    await saveNotionMapping(mapping());
    fixture.notion.workspaceName = '別のワークスペース';
    await connectWithToken('secret-ok');
    expect(await loadNotionMapping()).toEqual(EMPTY_MAPPING);
  });

  it('forgets everything on disconnect', async () => {
    await connectWithToken('secret-ok');
    await saveNotionMapping(mapping());
    await disconnectNotion();
    expect(await loadCredentials()).toBeNull();
    expect(await loadNotionMapping()).toEqual(EMPTY_MAPPING);
    expect(mockKeychain.size).toBe(0);
  });
});

describe('an expired sign-in', () => {
  beforeEach(async () => {
    exchange.mockResolvedValueOnce({
      accessToken: 'expired',
      refreshToken: 'refresh-1',
      workspaceName: 'w',
    });
    await connectWithOAuthCode({ code: 'c', redirectUri: 'https://r' });
  });

  it('is renewed on the way, and the new token is kept', async () => {
    exchange.mockResolvedValueOnce({
      accessToken: 'secret-ok',
      refreshToken: 'refresh-2',
      workspaceName: 'w',
    });
    await (await getNotionClient()).getMe();
    expect(exchange).toHaveBeenLastCalledWith({ refreshToken: 'refresh-1' });
    expect(await loadCredentials()).toMatchObject({
      accessToken: 'secret-ok',
      refreshToken: 'refresh-2',
    });
  });

  it('surfaces the original refusal when it cannot be renewed', async () => {
    exchange.mockRejectedValueOnce(new Error('server down'));
    await expect((await getNotionClient()).getMe()).rejects.toMatchObject({ status: 401 });
  });
});

describe('before setup is finished', () => {
  it('says what is missing', async () => {
    const run = async () => 'ran';
    await expect(withDaily(run)).rejects.toMatchObject({ missing: 'connection' });
    await connectWithToken('secret-ok');
    await expect(withDaily(run)).rejects.toMatchObject({ missing: 'daily' });
    await saveNotionMapping({ daily: fixture.daily, reflection: null });
    await expect(withDaily(run)).resolves.toBe('ran');
    await expect(withReflection(run)).rejects.toBeInstanceOf(NotionNotReadyError);
  });
});
