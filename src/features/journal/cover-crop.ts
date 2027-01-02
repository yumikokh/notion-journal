import { CELL_HEIGHT_RATIO } from './day-cell-layout';

/**
 * Crop-rect math for the 16:9 cover cropper.
 *
 * The cropper is an Instagram-style viewport: a ScrollView sized to the crop
 * frame whose content is the image rendered at "cover" fit for zoom 1
 * (`baseScale` below), zoomable up to MAX_ZOOM. The visible viewport maps
 * back to source-image pixels here.
 */

export type CropRect = {
  originX: number;
  originY: number;
  width: number;
  height: number;
};

export type CropViewport = {
  /** Source image size in pixels. */
  imageWidth: number;
  imageHeight: number;
  /** Crop frame size in display points. */
  frameWidth: number;
  frameHeight: number;
  /** ScrollView zoomScale (1 = image cover-fits the frame). */
  zoomScale: number;
  /** ScrollView contentOffset in display points. */
  offsetX: number;
  offsetY: number;
};

/** Scale from image pixels to display points at zoom 1 (cover fit). */
export function coverBaseScale(
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number,
): number {
  return Math.max(frameWidth / imageWidth, frameHeight / imageHeight);
}

/**
 * Map the visible viewport back to a source-image crop rect, clamped to the
 * image bounds (rounding at the edges could otherwise push it outside).
 */
export function computeCropRect(viewport: CropViewport): CropRect {
  const { imageWidth, imageHeight, frameWidth, frameHeight, zoomScale, offsetX, offsetY } =
    viewport;
  const scale = coverBaseScale(imageWidth, imageHeight, frameWidth, frameHeight) * zoomScale;

  const width = Math.min(imageWidth, Math.round(frameWidth / scale));
  const height = Math.min(imageHeight, Math.round(frameHeight / scale));
  const originX = Math.min(Math.max(0, Math.round(offsetX / scale)), imageWidth - width);
  const originY = Math.min(Math.max(0, Math.round(offsetY / scale)), imageHeight - height);
  return { originX, originY, width, height };
}

/**
 * What to save for a chosen 16:9 band: the band, and as much of the photo
 * above and below it as there is, up to the shape of a calendar cell.
 *
 * A cover is always shown around its center. Notion and the day's own page
 * cut a wide band out of it, which is still the chosen one; the calendar's
 * tall cells get a tall picture to cut from, not a strip of a wide one.
 */
export function withRoomForCalendar(band: CropRect, imageHeight: number): CropRect {
  const center = band.originY + band.height / 2;
  const room = Math.min(center, imageHeight - center, (band.width * CELL_HEIGHT_RATIO) / 2);
  const half = Math.max(band.height / 2, room);
  const originY = Math.max(0, Math.round(center - half));
  return { ...band, originY, height: Math.min(imageHeight - originY, Math.round(half * 2)) };
}

/** Size of a photo after a number of quarter turns. */
export function turnedSize(
  { width, height }: { width: number; height: number },
  turns: number,
): { width: number; height: number } {
  return turns % 2 === 0 ? { width, height } : { width: height, height: width };
}

/**
 * Where a part of the turned photo is in the photo before it was turned.
 * `turns` counts quarter turns to the left, `size` is the unturned photo's.
 */
export function beforeTurning(
  rect: CropRect,
  turns: number,
  size: { width: number; height: number },
): CropRect {
  if (turns === 0) return rect;
  // A turn to the left takes the right edge to the top.
  const last = turnedSize(size, turns - 1);
  const turnedBack = {
    originX: last.width - rect.originY - rect.height,
    originY: rect.originX,
    width: rect.height,
    height: rect.width,
  };
  return beforeTurning(turnedBack, turns - 1, size);
}

/**
 * Scale and position that make the whole photo, behind a box, show in it
 * what the box will show of the saved `rect`.
 */
export function placeBehindBox(
  rect: CropRect,
  box: { width: number; height: number },
): { scale: number; left: number; top: number } {
  const scale = coverBaseScale(rect.width, rect.height, box.width, box.height);
  return {
    scale,
    left: box.width / 2 - (rect.originX + rect.width / 2) * scale,
    top: box.height / 2 - (rect.originY + rect.height / 2) * scale,
  };
}
