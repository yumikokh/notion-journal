import { afterEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import type { DayPhotos } from '../use-day-photos';
import { DayPhotoStrip } from './day-photo-strip';

const PHOTOS = ['a', 'b', 'c'].map((id) => ({ uri: `ph://${id}`, width: 4000, height: 3000 }));

const onPick = jest.fn();
const onBrowse = jest.fn();
let renderer: ReactTestRenderer;

const show = (suggestions: DayPhotos) =>
  act(() => {
    renderer = TestRenderer.create(
      <DayPhotoStrip {...suggestions} onPick={onPick} onBrowse={onBrowse} />,
    );
  });
const buttons = () =>
  renderer.root
    .findAll((node) => typeof node.props.onPress === 'function')
    .map(({ props }) => ({
      label: (props.accessibilityLabel ?? props.label) as string | undefined,
      press: props.onPress as () => void,
    }))
    .filter(({ label }) => label !== undefined);
const labels = () => [...new Set(buttons().map(({ label }) => label))];
const press = (wanted: string) => act(() => buttons().find(({ label }) => label === wanted)?.press());

afterEach(() => {
  act(() => renderer.unmount());
  jest.clearAllMocks();
});

describe('the photos of the day', () => {
  it('offers every one of them, and any other photo', () => {
    show({ photos: PHOTOS });
    expect(labels()).toEqual([
      '3枚中1枚目をカバーにする',
      '3枚中2枚目をカバーにする',
      '3枚中3枚目をカバーにする',
      'ほかの写真',
    ]);
    press('3枚中2枚目をカバーにする');
    expect(onPick).toHaveBeenCalledWith(PHOTOS[1]);
    press('ほかの写真');
    expect(onBrowse).toHaveBeenCalledTimes(1);
  });

  it('asks for access only when the user wants the suggestions', () => {
    const ask = jest.fn();
    show({ photos: [], ask });
    expect(labels()).toContain('候補を出す');
    expect(ask).not.toHaveBeenCalled();
    press('候補を出す');
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('lets a user who allowed some photos only add to them', () => {
    const addMore = jest.fn();
    show({ photos: [], addMore });
    press('候補を追加');
    expect(addMore).toHaveBeenCalledTimes(1);
  });

  it('takes no room when there is nothing to offer', () => {
    show({ photos: [] });
    expect(renderer.toJSON()).toBeNull();
  });
});
