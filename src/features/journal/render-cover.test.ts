import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { PLAIN_LOOK, type PhotoLook } from '@/lib/photo-look';

import { renderCover } from './render-cover';

/** Everything done to the photo, in order. */
const mockSteps: unknown[][] = [];
let mockBase64: string | null = 'DATA';

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (source: unknown) => {
      mockSteps.push(['open', source]);
      const context = {
        crop: (rect: unknown) => (mockSteps.push(['crop', rect]), context),
        rotate: (degrees: number) => (mockSteps.push(['rotate', degrees]), context),
        resize: (size: unknown) => (mockSteps.push(['resize', size]), context),
        release: () => {},
        renderAsync: async () => ({
          release: () => {},
          saveAsync: async () => ({ uri: 'file:///cover.jpg', base64: mockBase64 }),
        }),
      };
      return context;
    },
  },
}));
jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    apply: async (_: unknown, look: unknown) => {
      mockSteps.push(['look', look]);
      return 'changed';
    },
  }),
}));

const source = { uri: 'ph://1', width: 4000, height: 3000 };
const rect = { originX: 0, originY: 500, width: 1600, height: 900 };

beforeEach(() => {
  mockSteps.length = 0;
  mockBase64 = 'DATA';
});

describe('renderCover', () => {
  it('only cuts a photo that was not edited', async () => {
    await expect(renderCover(source, { rect, turns: 0, look: PLAIN_LOOK })).resolves.toEqual({
      uri: 'file:///cover.jpg',
      base64: 'DATA',
    });
    expect(mockSteps).toEqual([
      ['open', 'ph://1'],
      ['crop', rect],
    ]);
  });

  it('cuts the photo as it was taken, then turns it', async () => {
    await renderCover(source, { rect, turns: 1, look: PLAIN_LOOK });
    expect(mockSteps.slice(1)).toEqual([
      ['crop', { originX: 2600, originY: 0, width: 900, height: 1600 }],
      ['rotate', -90],
    ]);
  });

  it('makes a large one smaller before changing its look', async () => {
    const look: PhotoLook = { ...PLAIN_LOOK, light: 0.4 };
    await renderCover(source, { rect: { ...rect, width: 3200 }, turns: 0, look });
    expect(mockSteps.slice(2)).toEqual([
      ['resize', { width: 2048 }],
      ['look', look],
      ['open', 'changed'],
    ]);
  });

  it('fails when there is nothing to upload', async () => {
    mockBase64 = null;
    await expect(renderCover(source, { rect, turns: 0, look: PLAIN_LOOK })).rejects.toThrow();
  });
});
