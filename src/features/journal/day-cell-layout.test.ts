import { describe, expect, it } from '@jest/globals';

import { coverShade, diaryLines } from './day-cell-layout';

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

describe('coverShade', () => {
  /** How dark it is, and how far down, for each stop. */
  const stops = (icons: number, diary: boolean) =>
    [...(coverShade(53, { icons, diary }) ?? '').matchAll(/0,0,0,([\d.]+)\)(?: (\d+)px)?/g)].map(
      ([, alpha, px]) => [Number(alpha), Number(px ?? 0)],
    );

  it('leaves a photo its colors when there is only the date on it', () => {
    expect(coverShade(53, { icons: 0, diary: false })).toBeNull();
  });

  it('ends under the icons, and goes further down for a second row of them', () => {
    const [one, two] = [stops(2, false), stops(3, false)];
    expect(one.at(-1)).toEqual([0, 33]);
    expect(two.at(-1)).toEqual([0, 46]);
    // Still dark where the last row of icons ends.
    expect(two.at(-2)).toEqual([0.3, 31]);
  });

  it('goes all the way down for a diary', () => {
    expect(stops(0, true).at(-1)?.[0]).toBeGreaterThan(0);
    expect(stops(3, true).at(-1)?.[0]).toBeGreaterThan(0);
  });
});
