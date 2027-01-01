/**
 * A copy of the texts in Notion, kept on this device to search in: Notion's
 * API finds pages by title only. Pages are read once and then again only
 * after they changed. Losing the copy costs nothing but the time to read
 * everything again.
 */

import { isFeeling, type Feeling } from '@/features/journal/feelings';
import type { Database } from '@/features/storage/device-store';
import type { JournalText, ReadProgress } from '@/features/storage/journal-store';

import { bodyText, joinTexts } from './plain-text';

/** A page as the list of pages tells it, before its body is read. */
export type SearchPage = {
  id: string;
  /** The database and columns it was read through; another source is another text. */
  source: string;
  kind: JournalText['kind'];
  date: string;
  feeling: Feeling | null;
  /** When it was last changed, as ISO 8601. */
  edited: string;
  /** What is written in its columns. */
  columns: string[];
};

export type RefreshOptions = {
  list(): Promise<SearchPage[]>;
  /** The body as markdown; null when the page is gone. */
  readBody(pageId: string): Promise<string | null>;
  onProgress(progress: ReadProgress): void;
  now?: number;
};

const SCHEMA_VERSION = 1;

/** Read a few at a time to stay under Notion's rate limit. */
const AT_ONCE = 3;

/**
 * Notion tells the time of a change only to the minute. A page read this
 * soon after one may change again without looking any different.
 */
const SETTLING_MS = 2 * 60_000;

export class TextIndex {
  /** Goes up when everything is dropped, so a refresh under way can tell. */
  private generation = 0;

  private constructor(private readonly db: Database) {}

  static async open(db: Database): Promise<TextIndex> {
    // What is deleted here is somebody's diary, so don't leave it in the file.
    await db.execAsync('PRAGMA secure_delete = ON');
    const [{ user_version: version }] = await db.getAllAsync<{ user_version: number }>(
      'PRAGMA user_version',
      [],
    );
    if (version !== SCHEMA_VERSION) {
      await db.execAsync(`
        DROP TABLE IF EXISTS pages;
        CREATE TABLE pages (
          id TEXT PRIMARY KEY NOT NULL,
          source TEXT NOT NULL,
          kind TEXT NOT NULL,
          date TEXT NOT NULL,
          feeling TEXT,
          edited TEXT NOT NULL,
          text TEXT NOT NULL
        );
        PRAGMA user_version = ${SCHEMA_VERSION};
      `);
    }
    return new TextIndex(db);
  }

  async read(sources: string[]): Promise<JournalText[]> {
    const rows = await this.db.getAllAsync<Omit<JournalText, 'feeling'> & { feeling: string }>(
      `SELECT kind, date, feeling, text FROM pages
        WHERE source IN (${sources.map(() => '?').join(', ')})`,
      sources,
    );
    return rows.map((row) => ({ ...row, feeling: isFeeling(row.feeling) ? row.feeling : null }));
  }

  /** Read what is new or changed, newest day first, and drop what is gone. */
  async refresh({ list, readBody, onProgress, now = Date.now() }: RefreshOptions): Promise<void> {
    const { generation } = this;
    const pages = await list();
    const rows = await this.db.getAllAsync<{ id: string; source: string; edited: string }>(
      'SELECT id, source, edited FROM pages',
      [],
    );
    const known = new Map(rows.map((row) => [row.id, row]));
    const changed = pages
      .filter((page) => {
        const row = known.get(page.id);
        return !row || row.source !== page.source || row.edited === '' || row.edited !== page.edited;
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const listed = new Set(pages.map((page) => page.id));
    for (const { id } of rows) if (!listed.has(id)) await this.remove(id);

    let done = 0;
    for (let i = 0; i < changed.length; i += AT_ONCE) {
      await Promise.all(
        changed.slice(i, i + AT_ONCE).map(async (page) => {
          const body = await readBody(page.id);
          if (generation !== this.generation) return;
          if (body === null) await this.remove(page.id);
          else await this.save(page, body, now);
          onProgress({ done: ++done, total: changed.length });
        }),
      );
      if (generation !== this.generation) return;
    }
  }

  async clear(): Promise<void> {
    this.generation++;
    await this.db.runAsync('DELETE FROM pages', []);
  }

  private async remove(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM pages WHERE id = ?', [id]);
  }

  private async save(page: SearchPage, body: string, now: number): Promise<void> {
    const settled = now - Date.parse(page.edited) > SETTLING_MS;
    await this.db.runAsync(
      `INSERT OR REPLACE INTO pages (id, source, kind, date, feeling, edited, text)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        page.id,
        page.source,
        page.kind,
        page.date,
        page.feeling,
        settled ? page.edited : '',
        joinTexts([...page.columns, bodyText(body)]),
      ],
    );
  }
}
