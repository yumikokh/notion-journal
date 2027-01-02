import { describe, expect, it } from '@jest/globals';

import { postToMarkdown } from '@/features/today/post';

import { bodyText, plainText } from './plain-text';

describe('plainText', () => {
  it('keeps the words and drops the marks', () => {
    expect(
      plainText(
        [
          '## 旅行の*計画*',
          '- [x] **切符**を買う',
          '  1. [時刻表](https://example.com/a_(b)?x=1)を見る',
          '> 引用<br>二行目',
          '---',
          '~~中止~~ `code` {color="blue_bg"}',
        ].join('\n'),
      ),
    ).toBe('旅行の計画\n切符を買う\n時刻表を見る\n引用\n二行目\n\n中止 code');
  });

  it('keeps marks that were typed as such', () => {
    expect(plainText('3 \\* 4 \\< 5 と \\[メモ\\] と snake_case')).toBe('3 * 4 < 5 と [メモ] と snake_case');
  });

  it('leaves out files and the addresses they come with', () => {
    expect(plainText('![写真 (1).jpg](https://files.test/secret?sig=abc)朝')).toBe('朝');
    expect(plainText('<file src="https://files.test/secret">a.pdf</file>夜')).toBe('夜');
  });

  it('takes the words out of tags', () => {
    expect(plainText('<callout icon="💡">\n覚え書き\n</callout>').trim()).toBe('覚え書き');
  });
});

it('reads posts without their times and moods, then the rest of the page', () => {
  const post = postToMarkdown({ time: '10:32', feeling: '(^^)', text: '散歩した\n*楽しい*' });
  expect(bodyText(`# メモ\n${post}\n\n- 牛乳`)).toBe('散歩した\n*楽しい*\nメモ\n\n牛乳');
});
