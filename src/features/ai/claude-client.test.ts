import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { CLAUDE_MODEL, askClaude, checkClaudeKey } from './claude-client';

const KEY = 'sk-ant-test';
const send = jest.fn<(url: string, init: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  send.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
const answer = (stop_reason: string, ...texts: string[]) =>
  reply(200, {
    stop_reason,
    content: [{ type: 'thinking', thinking: '' }, ...texts.map((text) => ({ type: 'text', text }))],
  });
const ask = () => askClaude(KEY, '指示', '散歩した');

beforeEach(() => {
  send.mockReset();
  globalThis.fetch = send as unknown as typeof fetch;
});

describe('askClaude', () => {
  it('sends the instructions and the text to Anthropic, and returns the words', async () => {
    answer('end_turn', ' 散歩をした', '日でした。\n');
    await expect(ask()).resolves.toBe('散歩をした日でした。');

    const [url, init] = send.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error' });
    expect(init.headers).toMatchObject({ 'x-api-key': KEY, 'anthropic-version': '2026-10-21' });
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: CLAUDE_MODEL,
      system: '指示',
      messages: [{ role: 'user', content: '散歩した' }],
    });
  });

  it.each([
    ['refusal', 'refused'],
    ['model_context_window_exceeded', 'tooLong'],
    ['max_tokens', 'failed'],
  ])('never passes off an unfinished answer as a whole one (%s)', async (reason, code) => {
    answer(reason, '散歩をし');
    await expect(ask()).rejects.toMatchObject({ provider: 'claude', code });
  });

  it('fails on an answer without words', async () => {
    answer('end_turn');
    await expect(ask()).rejects.toMatchObject({ code: 'failed' });
  });

  it.each([
    [400, {}, 'rejected'],
    [401, {}, 'badKey'],
    [402, {}, 'noCredit'],
    [403, {}, 'rejected'],
    [413, {}, 'tooLong'],
    [429, {}, 'busy'],
    [429, { details: { error_code: 'enforced_spend_limit_reached' } }, 'noCredit'],
    [529, {}, 'busy'],
  ])('tells apart what went wrong (%i %p)', async (status, extra, code) => {
    reply(status, { type: 'error', error: { type: 'x', message: 'Claude said no', ...extra } });
    await expect(ask()).rejects.toMatchObject({ code, detail: 'Claude said no' });
  });

  it('copes with answers that are not from Claude', async () => {
    send.mockResolvedValueOnce(new Response('<html>', { status: 200 }));
    await expect(ask()).rejects.toMatchObject({ code: 'offline' });
    send.mockResolvedValueOnce(new Response('<html>', { status: 502 }));
    await expect(ask()).rejects.toMatchObject({ code: 'busy' });
  });

  it('says so when it cannot be reached, without giving away the key', async () => {
    send.mockRejectedValueOnce(new TypeError('offline'));
    const error = await ask().catch((reason: unknown) => reason);
    expect(error).toMatchObject({ code: 'offline' });
    expect(`${error} ${JSON.stringify(error)}`).not.toMatch(KEY);
  });

  it('gives up when no answer comes', async () => {
    jest.useFakeTimers();
    send.mockImplementationOnce(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const asked = expect(ask()).rejects.toMatchObject({ code: 'offline' });
    await jest.advanceTimersByTimeAsync(120_000);
    await asked;
    jest.useRealTimers();
  });
});

describe('checkClaudeKey', () => {
  it('looks up the model, which costs nothing', async () => {
    reply(200, { id: CLAUDE_MODEL });
    await checkClaudeKey(KEY);
    expect(send.mock.calls[0][0]).toBe(`https://api.anthropic.com/v1/models/${CLAUDE_MODEL}`);
    expect(send.mock.calls[0][1].method).toBeUndefined();
  });

  it('does not send what cannot be a key', async () => {
    await expect(checkClaudeKey('ここにキー')).rejects.toMatchObject({ code: 'badKey' });
    expect(send).not.toHaveBeenCalled();
  });
});
