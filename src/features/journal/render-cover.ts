import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { applyPhotoLook, isPlainLook, type PhotoLook } from '@/lib/photo-look';

import { beforeTurning, type CropRect } from './cover-crop';

/** Enough for Notion on a large screen; a tall photo at full size is too much to send. */
const MAX_COVER_WIDTH = 2048;

/** What the user decided in the cropper. */
export type CoverEdit = {
  /** What to keep of the photo, as it is after turning. */
  rect: CropRect;
  /** Quarter turns to the left. */
  turns: number;
  look: PhotoLook;
};

/** The edited photo as a file, and as the data to upload. */
export async function renderCover(
  source: { uri: string; width: number; height: number },
  { rect, turns, look }: CoverEdit,
): Promise<{ uri: string; base64: string }> {
  // Cut before anything else, so only what is kept has to be worked on.
  const context = ImageManipulator.manipulate(source.uri).crop(beforeTurning(rect, turns, source));
  if (turns > 0) context.rotate(-90 * turns);
  if (rect.width > MAX_COVER_WIDTH) context.resize({ width: MAX_COVER_WIDTH });
  let photo = await context.renderAsync();
  context.release();

  if (!isPlainLook(look)) {
    const changed = await applyPhotoLook(photo, look);
    photo.release();
    // Only photos of the manipulator's own can be saved.
    photo = await ImageManipulator.manipulate(changed).renderAsync();
  }
  const saved = await photo.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  photo.release();
  if (!saved.base64) throw new Error('the cover has no data');
  return { uri: saved.uri, base64: saved.base64 };
}
