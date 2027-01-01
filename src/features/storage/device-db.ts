/**
 * Opens the databases on this device. The journal kept here, and its photos,
 * are in the app's document folder, which iOS includes in the phone's own
 * backup. The copy of Notion's texts for searching is in the cache folder:
 * it isn't backed up, and can always be made again.
 */

import { Directory, File, Paths } from 'expo-file-system';
import { openDatabaseAsync } from 'expo-sqlite';

import { TextIndex } from '@/features/search/text-index';

import { DeviceStore, type PhotoFiles } from './device-store';

const photoFile = (name: string) => new File(Paths.document, 'covers', name);

const photos: PhotoFiles = {
  save: async (name, bytes) => {
    new Directory(Paths.document, 'covers').create({ intermediates: true, idempotent: true });
    photoFile(name).write(bytes);
  },
  read: (name) => photoFile(name).bytes(),
  remove: async (name) => photoFile(name).delete(),
  uri: (name) => photoFile(name).uri,
};

/** Open once, on first use. Failing to must not stick until the app is restarted. */
function openOnce<T>(open: () => Promise<T>): () => Promise<T> {
  let opened: Promise<T> | null = null;
  return () => {
    if (opened) return opened;
    const opening = open();
    opened = opening;
    opening.catch(() => {
      if (opened === opening) opened = null;
    });
    return opening;
  };
}

/** The on-device journal. */
export const openDeviceStore = openOnce(async () =>
  DeviceStore.open(await openDatabaseAsync('nikki.db'), photos),
);

/** What has been read from Notion for searching. */
export const openTextIndex = openOnce(async () =>
  TextIndex.open(await openDatabaseAsync('nikki-search.db', undefined, Paths.cache.uri)),
);
