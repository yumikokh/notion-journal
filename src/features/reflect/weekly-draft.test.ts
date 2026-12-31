import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { emptyMonthEntry } from '@/features/notion/mapping';
import type { Operation } from '@/features/outbox/outbox';
import { OnDeviceAiError, generate } from '@/lib/on-device-ai';

import { changedFields, parseDraft } from './use-reflection-draft';
import { mergePendingReflection } from './use-weekly-reflection';
import { summarizeWeek } from './week-material';
import { applyAiDraft, buildWeekPrompt, draftWeek, parseWeeklyDraft } from './weekly-draft';
import {
  REFLECTION_FIELD_KEYS,
  emptyWeeklyReflection,
  type ReflectionFields,
} from './weekly-reflection';

jest.mock('expo-secure-store', () => ({}));
jest.mock('@/features/outbox/instance', () => ({}));
jest.mock('@/lib/on-device-ai', () => {
  const generate = jest.fn();
  return {
    ...jest.requireActual<typeof import('@/lib/on-device-ai')>('@/lib/on-device-ai'),
    generate,
    summarizeText: generate,
  };
});

const ask = jest.mocked(generate);

const MONDAY = '2026-06-08';
const SUNDAY = '2026-06-14';
const saved = emptyWeeklyReflection(MONDAY, SUNDAY);

describe('summarizeWeek', () => {
  it('counts posts and moods, happiest first', () => {
    const entries = [
      { ...emptyMonthEntry(MONDAY, '1'), feeling: '(TT)' },
      { ...emptyMonthEntry('2026-06-09', '2'), feeling: '(^^)' },
    ];
    const bodies = { [MONDAY]: '**09:00** (TT) 雨\n**10:00** コーヒー\n**20:00** (TT)' };
    expect(summarizeWeek(entries, bodies)).toEqual({
      recordedDays: 2,
      posts: 3,
      feelings: [
        { feeling: '(^^)', count: 1 }, // no posts, so the day's own mood
        { feeling: '(TT)', count: 2 },
      ],
    });
  });
});

describe('asking for an AI draft', () => {
  const habits = [
    { key: 'output', name: 'アウトプット' },
    { key: 'book', name: '読書' },
  ];
  const monday = {
    ...emptyMonthEntry(MONDAY, '1'),
    feeling: '(^^)',
    diary: 'よい日',
    habits: { output: true, book: false },
  };
  const tuesday = emptyMonthEntry('2026-06-09', '2');
  const event = {
    start: SUNDAY,
    end: SUNDAY,
    summary: '引っ越し',
    description: '業者は9時',
    calendarId: 'primary',
  };
  const material = {
    entries: [tuesday, monday],
    bodies: { [MONDAY]: '月曜の本文', '2026-06-09': '火曜の本文' },
    events: [event],
  };
  const answer = [
    '【まとめ】',
    '静かな週でした。',
    '',
    '【よかったこと】',
    '- 散歩した',
    '・ 本を読んだ',
    '【よくなかったこと】',
    '【トライできること】早く寝てみる',
    '## 【次の目標】',
    '- 3回走る',
  ].join('\n');

  beforeEach(() => {
    ask.mockReset();
  });

  it('gives the days in order, in the names the user chose', () => {
    expect(buildWeekPrompt(material, habits)).toBe(
      [
        `## ${MONDAY}\n- 気分: (^^)\n- 習慣: アウトプット\n- 日記: よい日\n\n月曜の本文`,
        '## 2026-06-09\n\n火曜の本文',
        `# カレンダーの予定\n\n## ${SUNDAY}\n- 終日 引っ越し — 業者は9時`,
      ].join('\n\n'),
    );
  });

  it('reads the answer by its headings', () => {
    expect(parseWeeklyDraft(answer)).toEqual({
      summary: '静かな週でした。',
      fields: {
        good: '散歩した\n本を読んだ',
        problem: '',
        tryNext: '早く寝てみる',
        nextGoal: '3回走る',
      },
    });
  });

  it('ignores what was not asked for', () => {
    expect(parseWeeklyDraft(`前置き\n${answer}\n【おまけ】\n- 余分`)).toEqual(parseWeeklyDraft(answer));
    expect(parseWeeklyDraft('お手伝いできません。')).toBeNull();
    expect(parseWeeklyDraft('【まとめ】\n静かな週でした。')).toBeNull();
  });

  it('shortens the week only when it does not fit', async () => {
    ask.mockResolvedValueOnce(answer);
    await expect(draftWeek(material, habits)).resolves.toMatchObject({ summary: '静かな週でした。' });
    expect(ask).toHaveBeenCalledTimes(1);

    ask
      .mockReset()
      .mockRejectedValueOnce(new OnDeviceAiError('tooLong', ''))
      .mockResolvedValueOnce('短い火曜')
      .mockResolvedValueOnce(answer);
    await draftWeek(material, habits);
    const [, second, third] = ask.mock.calls.map(([, prompt]) => prompt);
    expect(second).toBe('火曜の本文'); // Monday already has a diary to stand in for it
    expect(third).toMatch('短い火曜');
    expect(third).not.toMatch('月曜の本文');
    expect(third).not.toMatch('業者は9時');
  });

  it('fails rather than offering an empty draft', async () => {
    ask.mockResolvedValueOnce('お手伝いできません。');
    await expect(draftWeek(material, habits)).rejects.toMatchObject({ code: 'failed' });
    ask.mockRejectedValueOnce(new OnDeviceAiError('refused', ''));
    await expect(draftWeek(material, habits)).rejects.toMatchObject({ code: 'refused' });
  });

  it('can leave what is already written alone', () => {
    const ai = { fields: { good: 'AI', problem: 'AI', tryNext: 'AI', nextGoal: 'AI' }, summary: 'S' };
    const current = { ...saved, good: '自分で書いた', bodyMarkdown: '本文' };
    expect(applyAiDraft(ai, current, ['good', 'problem'], true)).toEqual({
      fields: { good: '自分で書いた', problem: 'AI' },
      summary: '', // the page already has a body
    });
    expect(applyAiDraft(ai, saved, [...REFLECTION_FIELD_KEYS], false)).toEqual({
      fields: ai.fields,
      summary: 'S',
    });
  });
});

describe('unsaved text', () => {
  it('survives being stored', () => {
    const draft = { fields: { good: 'a' }, summary: 's' };
    expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
    expect(parseDraft('{broken')).toEqual({ fields: {}, summary: '' });
    expect(parseDraft('{"fields":{"good":1,"other":"x"}}')).toEqual({ fields: {}, summary: '' });
  });

  it('counts as changed only when the words differ', () => {
    const current = { ...saved, good: 'a', problem: 'b' };
    const draft = { fields: { good: 'a \n', problem: '', tryNext: ' c' }, summary: '' };
    expect(changedFields(draft, current)).toEqual({ problem: '', tryNext: 'c' });
  });
});

describe('mergePendingReflection', () => {
  const save = (id: string, part: Partial<ReflectionFields>, weekStart = MONDAY): Operation => ({
    id,
    createdAt: '',
    attempts: 0,
    error: null,
    rejected: false,
    kind: 'reflection',
    weekStart,
    weekEnd: SUNDAY,
    fields: part,
    summary: '',
  });

  it('shows saves that are still waiting, newest last', () => {
    const { reflection, pending } = mergePendingReflection({ ...saved, problem: 'b' }, [
      save('1', { good: '前' }),
      save('2', { good: '後' }),
      save('3', { good: '別の週' }, '2026-06-15'),
    ]);
    expect(reflection).toMatchObject({ good: '後', problem: 'b' });
    expect(pending?.id).toBe('2');
  });

  it('has nothing pending otherwise', () => {
    expect(mergePendingReflection(saved, [])).toEqual({ reflection: saved, pending: null });
  });
});
