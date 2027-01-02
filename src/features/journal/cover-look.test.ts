import { describe, expect, it } from '@jest/globals';

import { PLAIN_LOOK, isPlainLook } from '@/lib/photo-look';

import { COVER_FILTERS, coverLook } from './cover-look';

describe('coverLook', () => {
  it('leaves the photo alone until something is chosen', () => {
    expect(coverLook('plain', 0)).toEqual(PLAIN_LOOK);
    expect(isPlainLook(coverLook('plain', 0))).toBe(true);
  });

  it('changes the photo with every other filter', () => {
    const others = COVER_FILTERS.filter(({ key }) => key !== 'plain');
    expect(others.filter(({ key }) => isPlainLook(coverLook(key, 0)))).toEqual([]);
  });

  it('adds the brightness to that of the filter', () => {
    expect(coverLook('plain', 0.5)).toEqual({ ...PLAIN_LOOK, light: 0.5 });
    const soft = coverLook('soft', 0);
    expect(coverLook('soft', -0.5)).toEqual({ ...soft, light: soft.light - 0.5 });
  });

  it('takes close to the middle of the slider for the middle', () => {
    expect(isPlainLook(coverLook('plain', 0.03))).toBe(true);
    expect(isPlainLook(coverLook('plain', -0.03))).toBe(true);
    expect(isPlainLook(coverLook('plain', 0.1))).toBe(false);
  });
});
