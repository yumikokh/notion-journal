import { describe, expect, it } from '@jest/globals';

import { sheetBottomPadding } from './capture-sheet-layout';

describe('sheetBottomPadding', () => {
  it('keeps breathing space between the input and an open keyboard', () => {
    expect(sheetBottomPadding(336, 34)).toBe(352);
  });

  it('clears the home indicator at rest', () => {
    expect(sheetBottomPadding(0, 34)).toBe(34);
  });

  it('keeps a minimum breathing space on devices with no bottom inset', () => {
    expect(sheetBottomPadding(0, 0)).toBe(16);
  });

  it('hands over from inset to keyboard continuously, without a jump', () => {
    // Mid-animation the keyboard (plus its breathing space) passes the inset.
    expect(sheetBottomPadding(17, 34)).toBe(34);
    expect(sheetBottomPadding(19, 34)).toBe(35);
  });
});
