import { describe, expect, it } from '@jest/globals';

import { FEELINGS, FEELING_EMOJI, isFeeling } from './feelings';

describe('feelings', () => {
  it('shows each one as an emoji of its own', () => {
    expect(new Set(FEELINGS.map((feeling) => FEELING_EMOJI[feeling])).size).toBe(FEELINGS.length);
  });

  it('keeps what is written in Notion, which recorded days depend on', () => {
    expect(FEELINGS).toEqual(['(^^)', '(˙-˙)', '(- -)', '(TT)', '(`A´)']);
    expect(isFeeling('😊')).toBe(false);
  });
});
