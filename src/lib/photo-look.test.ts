import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockApply = jest.fn(async (photo: unknown, _: unknown) => photo);
let mockNative: { apply: typeof mockApply } | null;
jest.mock('expo', () => ({ requireOptionalNativeModule: () => mockNative }));

const load = () => jest.requireActual<typeof import('./photo-look')>('./photo-look');
type Photo = Parameters<ReturnType<typeof load>['applyPhotoLook']>[0];
const photo = { id: 1 } as unknown as Photo;

beforeEach(() => {
  jest.resetModules();
  mockNative = { apply: mockApply };
});

describe('applyPhotoLook', () => {
  it('hands the photo and the look to the phone', async () => {
    const { PLAIN_LOOK, applyPhotoLook, canChangeLook } = load();
    expect(canChangeLook).toBe(true);
    const look = { ...PLAIN_LOOK, light: 0.5 };
    await applyPhotoLook(photo, look);
    expect(mockApply).toHaveBeenCalledWith(photo, look);
  });

  it('says so in a build that does not have it', async () => {
    mockNative = null;
    const { PLAIN_LOOK, applyPhotoLook, canChangeLook } = load();
    expect(canChangeLook).toBe(false);
    await expect(applyPhotoLook(photo, PLAIN_LOOK)).rejects.toThrow();
  });
});

it('tells a changed look from the photo as it is', () => {
  const { PLAIN_LOOK, isPlainLook } = load();
  expect(isPlainLook({ ...PLAIN_LOOK })).toBe(true);
  expect(isPlainLook({ ...PLAIN_LOOK, saturation: 0 })).toBe(false);
});
