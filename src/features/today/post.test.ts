import { describe, expect, it } from '@jest/globals';

import {
  appendPostToBody,
  bodyHasPost,
  formatTimeLabel,
  parseBody,
  postToBlock,
  postToMarkdown,
  postsToText,
  type Post,
} from './post';

const post = (time: string, text: string, feeling: Post['feeling'] = null): Post => ({
  time,
  feeling,
  text,
});

it('zero-pads the time', () => {
  expect(formatTimeLabel(new Date(2026, 6, 6, 9, 5))).toBe('09:05');
});

describe('parseBody', () => {
  it('reads posts in page order, with or without a mood', () => {
    const body = ['**09:12** (^^) 朝のコーヒー', '**12:34** カレー', '**21:00** (- -)', '**追記** 忘れてた'];
    expect(parseBody(body.join('\n'))).toEqual({
      posts: [
        post('09:12', '朝のコーヒー', '(^^)'),
        post('12:34', 'カレー'),
        post('21:00', '', '(- -)'),
        post('追記', '忘れてた'),
      ],
      rest: '',
    });
  });

  it('keeps everything that is not a post apart', () => {
    const body = ['# 今日のメモ', '自由な文章。', '', '**18:30** 夕方', '', '## 夜', 'おしまい'];
    expect(parseBody(body.join('\n'))).toEqual({
      posts: [post('18:30', '夕方')],
      rest: '# 今日のメモ\n自由な文章。\n\n\n## 夜\nおしまい',
    });
  });

  it('reads multi-line posts, however they were stored', () => {
    expect(parseBody('**21:00** 気付き<br />続き').posts).toEqual([post('21:00', '気付き\n続き')]);
    // Earlier versions wrote each line as its own paragraph.
    expect(parseBody('**21:00** 気付き\n続き\n\n**22:00** 就寝').posts).toEqual([
      post('21:00', '気付き\n続き'),
      post('22:00', '就寝'),
    ]);
  });

  it('ends a post where another block begins', () => {
    const body = ['**14:43** Test', '<empty-block/>', 'ほほほ', '**15:04** あ', '- 👍 リスト'];
    expect(parseBody(body.join('\n'))).toEqual({
      posts: [post('14:43', 'Test'), post('15:04', 'あ')],
      rest: '<empty-block/>\nほほほ\n- 👍 リスト',
    });
  });

  it('undoes markdown escaping', () => {
    expect(parseBody('**10:00** (\\`A´) 2\\*3 \\[x\\]').posts).toEqual([
      post('10:00', '2*3 [x]', '(`A´)'),
    ]);
  });

  it('is empty for an empty page', () => {
    expect(parseBody('')).toEqual({ posts: [], rest: '' });
  });
});

describe('writing', () => {
  const tricky = post('10:32', '1行目\n2行目 \\o/ *強調*', '(`A´)');

  it('makes one paragraph with the time in bold', () => {
    expect(postToBlock(post('10:32', 'いい天気', '(^^)'))).toEqual({
      object: 'block',
      type: 'paragraph',
      paragraph: {
        rich_text: [
          { type: 'text', text: { content: '10:32' }, annotations: { bold: true } },
          { type: 'text', text: { content: ' (^^) いい天気' } },
        ],
      },
    });
  });

  it('reads back exactly what was posted', () => {
    expect(parseBody(postToMarkdown(tricky)).posts).toEqual([tricky]);
  });

  it('adds to the end of the cached body', () => {
    expect(appendPostToBody('前の文章\n\n', post('10:32', 'あ'))).toBe('前の文章\n**10:32** あ');
    expect(appendPostToBody('', post('10:32', 'あ'))).toBe('**10:32** あ');
  });

  it('recognizes a post that already arrived, but not a similar one', () => {
    const body = postToMarkdown(tricky);
    expect(bodyHasPost(body, tricky)).toBe(true);
    expect(bodyHasPost(body, { ...tricky, time: '10:33' })).toBe(false);
    expect(bodyHasPost(body, { ...tricky, text: '1行目' })).toBe(false);
  });

  it('hands posts to the summary as plain lines', () => {
    expect(postsToText([post('09:00', 'おはよう', '(^^)'), post('21:00', '', '(TT)')])).toBe(
      '09:00 (^^) おはよう\n21:00 (TT)',
    );
  });
});
