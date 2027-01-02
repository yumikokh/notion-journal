/** The photos taken on a day, from the library on the phone. */

import { Asset, AssetField, MediaSubtype, MediaType, Query } from 'expo-media-library';

import { addDays, parseDateKey } from '@/lib/date';

export type DayPhoto = {
  /** A `ph://` address, which shows and crops like any other image. */
  uri: string;
  width: number;
  height: number;
};

/** More than anyone scrolls through; a day abroad stays quick to open. */
const MAX_PHOTOS = 200;

async function isScreenshot(id: string): Promise<boolean> {
  return (await new Asset(id).getMediaSubtypes()).includes(MediaSubtype.SCREENSHOT);
}

/** In the order they were taken, without screenshots. Needs access to the library. */
export async function findDayPhotos(date: string): Promise<DayPhoto[]> {
  const start = parseDateKey(date);
  const found = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.IMAGE)
    .gte(AssetField.CREATION_TIME, start.getTime())
    .lt(AssetField.CREATION_TIME, addDays(start, 1).getTime())
    .orderBy(AssetField.CREATION_TIME)
    .limit(MAX_PHOTOS)
    .exeForMetadata();
  const screenshots = await Promise.all(found.map(({ id }) => isScreenshot(id)));
  return found.flatMap(({ id, width, height }, i) =>
    width && height && !screenshots[i] ? [{ uri: id, width, height }] : [],
  );
}
