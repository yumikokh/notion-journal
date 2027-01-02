import { describe, expect, it } from '@jest/globals';

import { diaryLines } from './day-cell-layout';

describe('diaryLines', () => {
  it('keeps the same room for the diary while the habits fit beside the date', () => {
    expect(diaryLines(53, 74, 0)).toBe(4);
    expect(diaryLines(53, 74, 2)).toBe(4);
  });

  it('gives up lines for habits that need rows of their own', () => {
    expect(diaryLines(53, 74, 3)).toBe(3);
    expect(diaryLines(53, 74, 5)).toBe(3);
    expect(diaryLines(53, 74, 6)).toBe(2);
  });

  it('always leaves a line', () => {
    expect(diaryLines(30, 40, 9)).toBe(1);
  });
});
