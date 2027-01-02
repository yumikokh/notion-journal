import { Image } from 'expo-image';
import { ImageManipulator } from 'expo-image-manipulator';
import { useEffect, useMemo, useState } from 'react';

import { latestOnly } from '@/lib/latest-only';
import {
  applyPhotoLook,
  canChangeLook,
  isPlainLook,
  type PhotoLook,
  type PhotoRef,
} from '@/lib/photo-look';

import { COVER_FILTERS, coverLook, type CoverFilterKey } from './cover-look';

/** Sharp on the screen, and small enough to follow a finger on the slider. */
const PREVIEW_SIZE = 1600;
const SAMPLE_WIDTH = 200;
/** The one on the screen, and the one the screen may not have let go of yet. */
const PREVIEWS_KEPT = 2;

export type CoverSamples = Partial<Record<CoverFilterKey, PhotoRef>>;

/**
 * The look being chosen for a cover, with the photo as it makes it. `ready`
 * says the photo can be read: one that is only in iCloud takes a while.
 */
export function useCoverLook(uri: string, ready: boolean) {
  const [filter, setFilter] = useState<CoverFilterKey>('plain');
  const [light, setLight] = useState(0);
  const look = useMemo(() => coverLook(filter, light), [filter, light]);

  const [photo, setPhoto] = useState<PhotoRef | null>(null);
  const [samples, setSamples] = useState<CoverSamples>({});
  const [changed, setChanged] = useState<PhotoRef | null>(null);

  useEffect(() => {
    if (!ready || !canChangeLook) return;
    let gone = false;
    const prepare = async () => {
      const limit = { maxWidth: PREVIEW_SIZE, maxHeight: PREVIEW_SIZE };
      const small = await Image.loadAsync(uri, limit);
      if (gone) return;
      setPhoto(small);
      const sample = await ImageManipulator.manipulate(small)
        .resize({ width: SAMPLE_WIDTH })
        .renderAsync();
      const made = await Promise.all(
        COVER_FILTERS.map(async ({ key }) => {
          const own = coverLook(key, 0);
          return [key, isPlainLook(own) ? sample : await applyPhotoLook(sample, own)] as const;
        }),
      );
      if (!gone) setSamples(Object.fromEntries(made));
    };
    // Without these the photo can still be cropped and turned.
    prepare().catch(() => {});
    return () => {
      gone = true;
    };
  }, [uri, ready]);

  const [develop] = useState(() => {
    const previews: PhotoRef[] = [];
    return latestOnly(async (input: { photo: PhotoRef; look: PhotoLook }) => {
      const next = await applyPhotoLook(input.photo, input.look);
      setChanged(next);
      // Megabytes each, and the slider makes dozens of them a second.
      previews.push(next);
      if (previews.length > PREVIEWS_KEPT) previews.shift()?.release();
    });
  });
  // Also when nothing is changed, or the next filter would start with a
  // glimpse of the last one.
  useEffect(() => {
    if (photo) develop({ photo, look });
  }, [photo, look, develop]);

  return {
    look,
    filter,
    setFilter,
    light,
    setLight,
    samples,
    /** False until the look can be changed. */
    enabled: photo !== null,
    /**
     * What to show over the photo. Also when nothing is changed: this is there
     * at once where the photo has to load again, as it does when it is turned.
     */
    preview: isPlainLook(look) ? photo : changed,
  };
}
