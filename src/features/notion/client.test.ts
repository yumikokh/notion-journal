import { describe, expect, it, jest } from '@jest/globals';

import { FakeNotion } from '@/testing/fake-notion';

import { NotionApiError, NotionClient, NotionNetworkError, buildMultipartBody, queryAll } from './client';

function setup(onUnauthorized?: () => Promise<string | null>) {
  const notion = new FakeNotion();
  const sleep = jest.fn(async (_ms: number) => {});
  const client = new NotionClient({
    token: notion.token,
    fetch: notion.fetch,
    baseUrl: 'https://notion.test/v1',
    sleep,
    onUnauthorized,
  });
  return { notion, client, sleep };
}

describe('NotionClient', () => {
  it('reports what Notion answered', async () => {
    const { client } = setup();
    const failure = client.getPage('nope');
    await expect(failure).rejects.toBeInstanceOf(NotionApiError);
    await expect(failure).rejects.toMatchObject({ status: 404, code: 'object_not_found' });
  });

  it('tells a dead connection apart from a refusal', async () => {
    const { notion, client } = setup();
    notion.nextReplies.push('offline');
    await expect(client.getMe()).rejects.toBeInstanceOf(NotionNetworkError);
  });

  it('waits as long as Notion asks when rate limited, then goes on', async () => {
    const { notion, client, sleep } = setup();
    notion.nextReplies.push({ status: 429, json: {}, headers: { 'Retry-After': '3' } });
    await expect(client.getMe()).resolves.toBeDefined();
    expect(sleep).toHaveBeenCalledWith(3000);
  });

  it('gives up on a long rate limit instead of freezing', async () => {
    const { notion, client, sleep } = setup();
    notion.nextReplies.push({ status: 429, json: {}, headers: { 'Retry-After': '600' } });
    await expect(client.getMe()).rejects.toMatchObject({ status: 429 });
    expect(sleep).not.toHaveBeenCalled();
  });

  it('renews an expired token once and repeats the request', async () => {
    const { notion, client } = setup(async () => 'renewed');
    notion.token = 'renewed';
    await expect(client.getMe()).resolves.toBeDefined();
    expect(notion.requests).toHaveLength(2);
  });

  it('does not loop when the renewed token is refused too', async () => {
    const { notion, client } = setup(async () => 'also-bad');
    notion.token = 'something-else';
    await expect(client.getMe()).rejects.toMatchObject({ status: 401 });
    expect(notion.requests).toHaveLength(2);
  });
});

describe('queryAll', () => {
  it('follows the cursor to the end', async () => {
    const { notion, client } = setup();
    const id = notion.addSource('Many', { Title: { type: 'title' } });
    for (let i = 0; i < 230; i++) notion.addPage(id);
    expect(await queryAll(client, id, {})).toHaveLength(230);
  });
});

describe('buildMultipartBody', () => {
  it('wraps the raw bytes in a single form part', () => {
    const bytes = new Uint8Array([0, 255, 13, 10]);
    const body = buildMultipartBody('B', { bytes, filename: 'c.jpg', mimeType: 'image/jpeg' });
    const text = Buffer.from(body).toString('latin1');
    expect(text.startsWith('--B\r\n')).toBe(true);
    expect(text).toContain('name="file"; filename="c.jpg"\r\nContent-Type: image/jpeg\r\n\r\n');
    expect(text.endsWith('\r\n--B--\r\n')).toBe(true);
    const start = text.indexOf('\r\n\r\n') + 4;
    expect([...body.slice(start, start + 4)]).toEqual([0, 255, 13, 10]);
  });
});
