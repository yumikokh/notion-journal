import { afterEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { PLAIN_LOOK } from '@/lib/photo-look';

import { coverLook } from '../cover-look';
import type { CoverEdit } from '../render-cover';
import { CoverCropModal } from './cover-crop-modal';

/** The photos made in memory, by what was done to them. */
const mockPhoto = (made: string) => ({ made, release: () => {} });
jest.mock('expo-image', () => ({
  Image: Object.assign((_: unknown) => null, { loadAsync: async () => mockPhoto('small') }),
}));
jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: {
    manipulate: () => ({ resize: () => ({ renderAsync: async () => mockPhoto('sample') }) }),
  },
}));
jest.mock('@/lib/photo-look', () => ({
  ...jest.requireActual<typeof import('@/lib/photo-look')>('@/lib/photo-look'),
  canChangeLook: true,
  applyPhotoLook: async (_: unknown, look: unknown) => mockPhoto(JSON.stringify(look)),
}));
// The real provider shows nothing until the phone has told it the insets.
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
  SafeAreaView: ({ children }: { children: unknown }) => children,
}));
jest.mock('@expo/ui/swift-ui', () => ({
  Host: ({ children }: { children: unknown }) => children,
  Slider: () => null,
}));
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  accessibilityLabel: () => null,
  disabled: () => null,
  tint: () => null,
}));

const SOURCE = { uri: 'ph://1', width: 4000, height: 3000 };
const onConfirm = jest.fn<(edit: CoverEdit) => void>();
let renderer: ReactTestRenderer;

const open = async () => {
  await act(async () => {
    renderer = TestRenderer.create(
      <CoverCropModal
        date="2026-05-07"
        source={SOURCE}
        onCancel={() => {}}
        onConfirm={onConfirm}
      />,
    );
  });
  // The photo has been read.
  await act(async () => {
    renderer.root.findAll((node) => typeof node.props.onLoad === 'function')[0].props.onLoad();
  });
};
const press = (label: string) =>
  act(async () => {
    renderer.root
      .findAll(
        ({ props }) =>
          (props.accessibilityLabel ?? props.label) === label &&
          typeof props.onPress === 'function',
      )[0]
      .props.onPress();
  });
const slide = (value: number) =>
  act(async () => {
    renderer.root.findAll(({ props }) => props.onValueChange)[0].props.onValueChange(value);
  });
/** What is over the photo in the frame and in the day of the calendar. */
const shown = () =>
  renderer.root
    .findAll(({ props }) => 'preview' in props)
    .map(({ props }) => props.preview?.made ?? null);
const confirmed = async () => {
  await press('カバーにする');
  return onConfirm.mock.calls[0][0];
};

afterEach(() => {
  act(() => renderer.unmount());
  jest.clearAllMocks();
});

describe('editing a cover', () => {
  it('leaves the photo as it is when nothing is changed', async () => {
    await open();
    expect(await confirmed()).toMatchObject({ turns: 0, look: PLAIN_LOOK });
  });

  it('turns the photo, and starts from its middle again', async () => {
    await open();
    await press('左に90度回す');
    const { turns, rect } = await confirmed();
    expect(turns).toBe(1);
    // All of its width, which was its height.
    expect(rect).toMatchObject({ originX: 0, width: 3000 });
    expect(rect.originY + rect.height / 2).toBeCloseTo(2000, 0);
  });

  it('keeps a photo in sight while it is turned', async () => {
    await open();
    await press('左に90度回す');
    // The photo itself loads again, which would leave the frame black.
    expect(shown()).toEqual(['small', 'small']);
  });

  it('is back where it was after four turns', async () => {
    await open();
    for (let i = 0; i < 4; i++) await press('左に90度回す');
    expect((await confirmed()).turns).toBe(0);
  });

  it('shows the photo with the filter and the brightness, and saves it so', async () => {
    await open();
    expect(shown()).toEqual(['small', 'small']);
    await press('あざやか');
    await slide(0.4);
    const look = coverLook('vivid', 0.4);
    expect(shown()).toEqual([JSON.stringify(look), JSON.stringify(look)]);
    expect((await confirmed()).look).toEqual(look);
  });

  it('goes back to the photo itself', async () => {
    await open();
    await press('白黒');
    await press('そのまま');
    expect(shown()).toEqual(['small', 'small']);
    expect((await confirmed()).look).toEqual(PLAIN_LOOK);
  });
});
