import { describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import type { WeekPhoto } from '../week-facts';
import { photoRows, WeekPhotos } from './week-photos';

jest.mock('expo-image', () => ({ Image: 'Image' }));

const photo = (day: number): WeekPhoto => ({
  date: `2026-12-${String(20 + day)}`,
  url: `https://example.com/${day}.jpg`,
  caption: `${day}枚目`,
});

async function aspectsOf(photos: WeekPhoto[]): Promise<unknown[]> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(<WeekPhotos photos={photos} />);
  });
  const aspects = tree.root
    .findAll(({ type }) => String(type) === 'Image')
    .map(({ props }) => StyleSheet.flatten(props.style).aspectRatio);
  await act(async () => tree.unmount());
  return aspects;
}

describe('photoRows', () => {
  it.each([
    [0, []],
    [1, [1]],
    [2, [2]],
    [3, [3]],
    [4, [2, 2]],
    [5, [3, 2]],
    [6, [3, 3]],
    [7, [3, 2, 2]],
  ])('never leaves one of %i photos alone under others', (count, rows) => {
    const photos = Array.from({ length: count }, (_, index) => index);
    expect(photoRows(photos).map((row) => row.length)).toEqual(rows);
  });
});

describe('WeekPhotos', () => {
  it('shows a single photo wide, so that it does not fill the screen', async () => {
    expect(await aspectsOf([photo(1)])).toEqual([16 / 9]);
  });

  it('shows several photos less wide, as they are small', async () => {
    expect(await aspectsOf([photo(1), photo(2)])).toEqual([4 / 3, 4 / 3]);
  });
});
