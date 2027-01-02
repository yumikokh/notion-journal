/**
 * Brightness and colors of a photo, worked on by Core Image
 * (modules/photo-look). Nothing leaves the phone.
 */

import { requireOptionalNativeModule, type SharedRefType } from 'expo';

/** A photo in memory, as `expo-image` shows it and `expo-image-manipulator` cuts it. */
export type PhotoRef = SharedRefType<'image'>;

export type PhotoLook = {
  /** 0 leaves it; above is brighter, below darker. Black and white stay black and white. */
  light: number;
  /** 1 leaves it. */
  contrast: number;
  /** 1 leaves it, 0 is black and white. */
  saturation: number;
  /** 0 leaves it; above is more red and less blue. */
  warmth: number;
  /** 0 leaves it; above lifts the blacks to gray. */
  fade: number;
};

export const PLAIN_LOOK: PhotoLook = {
  light: 0,
  contrast: 1,
  saturation: 1,
  warmth: 0,
  fade: 0,
};

type PhotoLookModule = {
  apply(photo: PhotoRef, look: PhotoLook): Promise<PhotoRef>;
};

const native = requireOptionalNativeModule<PhotoLookModule>('PhotoLook');

/** False in a build from before the module was added. */
export const canChangeLook = native !== null;

export function isPlainLook(look: PhotoLook): boolean {
  return (Object.keys(PLAIN_LOOK) as (keyof PhotoLook)[]).every(
    (key) => look[key] === PLAIN_LOOK[key],
  );
}

/** A new photo with the look. The one passed in stays as it is. */
export async function applyPhotoLook(photo: PhotoRef, look: PhotoLook): Promise<PhotoRef> {
  if (!native) throw new Error('not in this build');
  return native.apply(photo, look);
}
