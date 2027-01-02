import { describe, expect, it } from '@jest/globals';

import type { Feeling } from '@/features/journal/feelings';
import { ANSWER, BODIES, ENTRIES, HABITS, WEEK } from '@/testing/week-fixture';

import { digestPage, isSamePage, plainLead, withHardDays } from './digest-text';
import { digestItems, parseDigest } from './week-digest';
import { buildWeekFacts, type WeekFacts } from './week-facts';
import { weekItems, type WeekItem } from './week-items';

const items = weekItems(ENTRIES, BODIES);
const facts = buildWeekFacts(
  WEEK,
  { entries: ENTRIES, bodies: BODIES, items, habits: HABITS, previous: [] },
  WEEK.end,
);

const moods = (...feelings: Feeling[]): WeekFacts => ({
  ...facts,
  habits: [],
  days: feelings.map((feeling) => ({ date: WEEK.start, feeling, ahead: false })),
});

describe('plainLead', () => {
  it('says what there was most of', () => {
    expect(plainLead(facts)).toBe('気分は「うれしい」が2日でいちばん多い。散歩は3日できた。');
  });

  it('copes with ties and with a single mood', () => {
    expect(plainLead(moods('(^^)', '(˙-˙)'))).toBe('気分は「うれしい」と「ふつう」が1日ずつ。');
    expect(plainLead(moods('(^^)', '(^^)'))).toBe('気分は「うれしい」が2日。');
    expect(plainLead(moods('(^^)', '(˙-˙)', '(- -)'))).toBe(
      '気分は「うれしい」、「ふつう」、「つかれた」が1日ずつ。',
    );
  });

  it('never brings up a habit that was not done', () => {
    const habits = facts.habits.map((habit) => ({ ...habit, count: 0 }));
    expect(plainLead({ ...facts, habits })).toBe('気分は「うれしい」が2日でいちばん多い。');
  });

  it('counts the entries of a journal without moods and habits', () => {
    const bare = { ...moods(), recordedDays: 5 };
    expect(plainLead({ ...bare, posts: 9 })).toBe('5日で9回書いた。写真は1枚。');
    expect(plainLead({ ...bare, posts: 0, photos: [] })).toBe('書いたのは5日。');
  });
});

describe('withHardDays', () => {
  const hard = (...dates: string[]): WeekItem[] =>
    dates.map((date) => ({ date: `2026-06-${date}`, feeling: '(TT)', text: '雨' }));

  it('mentions them when the AI could not know of them', () => {
    expect(withHardDays('歩いた。', items, null)).toBe('歩いた。水曜に、しんどいことがあった。');
    expect(withHardDays('歩きました。', hard('08', '08', '10'), 'polite')).toBe(
      '歩きました。月曜と水曜に、しんどいことがありました。',
    );
  });

  it('puts them first when there were many', () => {
    expect(withHardDays('歩いた。', hard('08', '09', '11'), 'plain')).toBe(
      'しんどい日が多かった。歩いた。',
    );
  });

  it('leaves the rest alone', () => {
    expect(withHardDays('歩いた。', digestItems(items), null)).toBe('歩いた。');
  });
});

describe('digestPage', () => {
  it('keeps the topics, and hard days in the words they were written', () => {
    const digest = parseDigest(ANSWER, digestItems(items));
    expect(digestPage('企画書が通った週。', digest, items, facts)).toBe(
      `企画書が通った週。
**仕事**　月曜に終わらなかった企画書が、金曜に通った。
**食べたもの**　火曜に、揚げたてのカレーパン。
水　会議が長引いた。
**習慣**　散歩3日、自炊1日`,
    );
  });

  it('lists what was written when there is no digest', () => {
    const long = { date: '2026-06-08', feeling: null, text: `長い\n話${'。'.repeat(300)}` };
    const lines = digestPage('5日書いた。', null, [long, ...items], { ...facts, habits: [] }).split('\n');
    expect(lines).toHaveLength(7);
    expect(lines[1]).toMatch(/^月　長い 話。+…$/);
    expect(lines[1].length).toBeLessThan(210);
    expect(lines[6]).toBe('金　企画書が通った。');
  });

  it('is known again after Notion has written it its own way', () => {
    const page = '**仕事**　「通った」(^^)\n水　雨';
    expect(isSamePage('**仕事**　「通った」\\(^^\\)\n\n水　雨\n', page)).toBe(true);
    expect(isSamePage('**仕事**　「通った」よ', page)).toBe(false);
  });
});
