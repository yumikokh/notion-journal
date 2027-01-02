import { describe, expect, it } from '@jest/globals';

import { journalFixture, onDate } from '@/testing/journal-fixture';

import {
  emptyWeeklyReflection,
  fieldsToProperties,
  hasSavedReflection,
  mappedFields,
  pageToWeeklyReflection,
  reflectionDate,
  splitBody,
} from './weekly-reflection';

const { reflection } = journalFixture();
const richText = (text: string) => ({ type: 'rich_text' as const, rich_text: [{ plain_text: text }] });
const page = {
  id: 'page-1',
  properties: {
    Date: { type: 'date' as const, ...onDate('2026-06-14') },
    よかったこと: richText('集中できた'),
    次の具体目標: richText('週3回歩く'),
  },
};
const empty = emptyWeeklyReflection('2026-06-08', '2026-06-14');

it('reads the fields that are there', () => {
  expect(pageToWeeklyReflection(page, '本文', '2026-06-08', '2026-06-14', reflection)).toEqual({
    ...empty,
    notionPageId: 'page-1',
    good: '集中できた',
    nextGoal: '週3回歩く',
    bodyMarkdown: '本文',
  });
  expect(reflectionDate(page, reflection)).toBe('2026-06-14');
});

describe('a database without some of the columns', () => {
  const partial = { ...reflection, properties: { ...reflection.properties, problem: null } };

  it('offers only the fields it has', () => {
    expect(mappedFields(partial)).toEqual(['good', 'tryNext', 'nextGoal']);
  });

  it('never writes to the others', () => {
    expect(fieldsToProperties({ good: 'a', problem: 'b' }, partial)).toEqual({
      よかったこと: { rich_text: [{ text: { content: 'a' } }] },
    });
  });
});

it('writes a cleared field as empty, and leaves unmentioned ones out', () => {
  expect(fieldsToProperties({ good: '' }, reflection)).toEqual({ よかったこと: { rich_text: [] } });
});

describe('hasSavedReflection', () => {
  const saved = { ...empty, notionPageId: 'page-1' };

  it('needs a page with something on it', () => {
    expect(hasSavedReflection({ ...empty, good: 'まだ送っていない' })).toBe(false);
    expect(hasSavedReflection(saved)).toBe(false);
    expect(hasSavedReflection({ ...saved, tryNext: '早寝' })).toBe(true);
    expect(hasSavedReflection({ ...saved, bodyMarkdown: '本文だけ' })).toBe(true);
  });
});

describe('splitBody', () => {
  it('takes the summary out from under its heading', () => {
    expect(splitBody('前書き\n## サマリー\n静かな週。\n## 予定\n- 旅行')).toEqual({
      summary: '静かな週。',
      rest: '前書き\n## 予定\n- 旅行',
    });
  });

  it('takes plain text as a summary, and structured text as the rest', () => {
    expect(splitBody('静かな週。\n')).toEqual({ summary: '静かな週。', rest: '' });
    expect(splitBody('## 予定\n旅行')).toEqual({ summary: '', rest: '## 予定\n旅行' });
    expect(splitBody('')).toEqual({ summary: '', rest: '' });
  });
});
