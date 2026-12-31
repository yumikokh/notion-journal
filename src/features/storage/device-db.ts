/**
 * Opens the on-device journal. Both the database and the photos are in the
 * app's document folder, which iOS includes in the phone's own backup.
 */

import { Directory, File, Paths } from 'expo-file-system';
import { openDatabaseAsync } from 'expo-sqlite';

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

let opened: Promise<DeviceStore> | null = null;

/** The on-device journal, created on first use. */
export function openDeviceStore(): Promise<DeviceStore> {
  if (opened) return opened;
  const opening = openDatabaseAsync('nikki.db').then((db) => DeviceStore.open(db, photos));
  opened = opening;
  // Failing to open must not stick until the app is restarted.
  opening.catch(() => {
    if (opened === opening) opened = null;
  });
  return opening;
}
