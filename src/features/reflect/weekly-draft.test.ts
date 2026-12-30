import { describe, expect, it, jest } from '@jest/globals';

import { emptyMonthEntry } from '@/features/notion/mapping';
import type { Operation } from '@/features/outbox/outbox';

import { changedFields, parseDraft } from './use-reflection-draft';
import { mergePendingReflection } from './use-weekly-reflection';
import { summarizeWeek } from './week-material';
import { applyAiDraft, buildDraftRequest, parseWeeklyDraft } from './weekly-draft';
import {
  REFLECTION_FIELD_KEYS,
  emptyWeeklyReflection,
  type ReflectionFields,
} from './weekly-reflection';

jest.mock('expo-secure-store', () => ({}));
jest.mock('@/features/outbox/instance', () => ({}));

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
  it('sends the entries themselves', () => {
    const entry = {
      ...emptyMonthEntry(MONDAY, '1'),
      feeling: '(^^)',
      diary: 'よい日',
      habits: { output: true, book: false },
    };
    const material = { entries: [entry], bodies: { [MONDAY]: '本文' }, events: [] };
    expect(buildDraftRequest({ start: MONDAY, end: SUNDAY }, material)).toEqual({
      weekStart: MONDAY,
      weekEnd: SUNDAY,
      entries: [{ date: MONDAY, feeling: '(^^)', habits: ['output'], diary: 'よい日', body: '本文' }],
      calendarContext: undefined,
    });
  });

  it('turns the lists of the answer into lines', () => {
    const answer = { summary: ' 静か ', good: ['a', ' b '], problem: [], tryNext: ['c'], nextGoal: ['d'] };
    expect(parseWeeklyDraft(answer)).toEqual({
      summary: '静か',
      fields: { good: 'a\nb', problem: '', tryNext: 'c', nextGoal: 'd' },
    });
    expect(parseWeeklyDraft({ ...answer, good: 'a' })).toBeNull();
    expect(parseWeeklyDraft(null)).toBeNull();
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
