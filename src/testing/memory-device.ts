import type { DatabaseSync, SQLInputValue } from 'node:sqlite';

import { DeviceStore, type Database, type PhotoFiles } from '@/features/storage/device-store';

/** A real SQLite in memory, behind the same interface as expo-sqlite. */
export function memoryDatabase(): Database {
  // Jest can't resolve `node:sqlite` as an import.
  const { DatabaseSync: Sqlite } = process.getBuiltinModule('node:sqlite');
  const db: DatabaseSync = new Sqlite(':memory:');
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params) => db.prepare(sql).run(...(params as SQLInputValue[])),
    getAllAsync: async <T>(sql: string, params: (string | number | null)[]) =>
      db.prepare(sql).all(...params) as T[],
    withTransactionAsync: async (task) => {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export function memoryPhotos(): PhotoFiles & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    save: async (name, bytes) => void files.set(name, bytes),
    read: async (name) => files.get(name) ?? Promise.reject(new Error(`no photo ${name}`)),
    remove: async (name) => void files.delete(name),
    uri: (name) => `file:///covers/${name}`,
  };
}

export async function memoryDevice() {
  const db = memoryDatabase();
  const photos = memoryPhotos();
  return { db, photos, device: await DeviceStore.open(db, photos) };
}
