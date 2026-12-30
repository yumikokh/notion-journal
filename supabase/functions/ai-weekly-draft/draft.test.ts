import { describe, expect, it } from '@jest/globals';

import { buildPromptBody, parseDraft, readRequest, type DraftRequest } from './draft';

const entry = { date: '2026-06-08', feeling: '(^^)', habits: ['output'], diary: '日記', body: '本文' };
const request = { weekStart: '2026-06-08', weekEnd: '2026-06-14', entries: [entry] };

describe('readRequest', () => {
  it('accepts what the app sends', () => {
    expect(readRequest(request)).toEqual({ ...request, calendarContext: '' });
  });

  it('refuses requests it can do nothing with', () => {
    for (const bad of [
      null,
      { ...request, weekStart: 'today' },
      { ...request, weekEnd: '2026-06-01' },
      { ...request, entries: 'x' },
      { ...request, entries: [{ date: 'nope' }] },
    ]) {
      expect(readRequest(bad)).toHaveProperty('error');
    }
  });

  it('limits how much one call can cost', () => {
    const entries = Array.from({ length: 20 }, () => ({ ...entry, body: 'あ'.repeat(50_000) }));
    const read = readRequest({ ...request, entries }) as DraftRequest;
    expect(read.entries).toHaveLength(7);
    expect(read.entries[0].body).toHaveLength(12_000);
  });
});

it('writes only what each day has into the prompt', () => {
  const quiet = { date: '2026-06-09', feeling: null, habits: [], diary: '', body: '' };
  const prompt = buildPromptBody({ ...request, entries: [entry, quiet], calendarContext: '- 会議' });
  expect(prompt).toContain('## 2026-06-08\n- 気分: (^^)\n- 習慣: output\n- 日記: 日記\n\n本文');
  expect(prompt).toContain('## 2026-06-09\n\n# カレンダーの予定\n\n- 会議');
});

describe('parseDraft', () => {
  const draft = { summary: 's', good: ['a'], problem: [], tryNext: [], nextGoal: ['b'] };

  it('reads the JSON even inside a code fence', () => {
    expect(parseDraft('```json\n' + JSON.stringify(draft) + '\n```')).toEqual(draft);
  });

  it('refuses anything else', () => {
    expect(parseDraft('すみません')).toBeNull();
    expect(parseDraft('{"summary": "s"}')).toBeNull();
    expect(parseDraft('{broken}')).toBeNull();
  });
});
