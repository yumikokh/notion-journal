/**
 * What this device knows of the texts in Notion, to search in. Notion finds
 * words in the columns of a database but not in the bodies of its pages, and
 * gives those out one request at a time. So bodies are read from the newest
 * day backwards, a limited number per visit, and then again only after they
 * changed. Losing the copy costs nothing but reading again.
 */

import { isFeeling, type Feeling } from '@/features/journal/feelings';
import type { Database } from '@/features/storage/device-store';
import type { JournalText, JournalTexts, ReadProgress } from '@/features/storage/journal-store';
import { addDays, parseDateKey, toDateKey } from '@/lib/date';

import { bodyText, joinTexts } from './plain-text';

/** A page as a list of pages tells it, without its body. */
export type SearchPage = {
  id: string;
  /** The database and columns it was read through; another source is another text. */
  source: string;
  kind: JournalText['kind'];
  date: string;
  feeling: Feeling | null;
  /** When it was made and last changed, as ISO 8601. */
  created: string;
  edited: string;
  /** What is written in its columns. */
  columns: string[];
};

/** A database that can be searched. Every call is one request per hundred pages. */
export type SearchSource = {
  key: string;
  kind: JournalText['kind'];
  /** Pages changed at or after a time, and the ids of those that have no date any more. */
  changedSince(time: string): Promise<{ pages: SearchPage[]; gone: string[] }>;
  /** The latest pages before a day, newest first; null = the latest of all. */
  before(date: string | null, limit: number): Promise<{ pages: SearchPage[]; more: boolean }>;
  /** Pages with every word somewhere in their columns, newest first. */
  find(words: string[], cursor?: string): Promise<{ pages: SearchPage[]; next: string | null }>;
};

export type RefreshOptions = {
  sources: SearchSource[];
  /** The body as markdown; null when the page is gone. */
  readBody(pageId: string): Promise<string | null>;
  /** How many days to read at most, changed ones and older ones together. */
  days: number;
  onProgress?(progress: ReadProgress): void;
  now?: number;
  /** Time to take for each few pages. */
  paceMs?: number;
};

const SCHEMA_VERSION = 2;

/**
 * Notion allows 180 requests a minute, and the rest of the app needs some of
 * them. Going faster only ends in being told to wait.
 */
const AT_ONCE = 3;
const PACE_MS = 1_200;

/**
 * Notion tells the time of a change only to the minute. A page read this
 * soon after one may change again without looking any different.
 */
const SETTLING_MS = 2 * 60_000;

/** `since` of a source that is known back to its first page. */
const BEGINNING = '';

type PageRow = Omit<SearchPage, 'columns' | 'feeling'> & {
  feeling: string | null;
  fields: string;
  /** Null until it is read. */
  body: string | null;
};
type SourceRow = {
  source: string;
  /** The latest change seen: what comes after it is news. */
  looked: string;
  /** Every page from this day on is listed here. */
  since: string;
};

export class TextIndex {
  /** Goes up when everything is dropped, so that what was under way can tell. */
  private generation = 0;
  private lastRefresh: Promise<void> = Promise.resolve();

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
        DROP TABLE IF EXISTS old_pages;
        ${version === 1 ? 'ALTER TABLE pages RENAME TO old_pages;' : 'DROP TABLE IF EXISTS pages;'}
        DROP TABLE IF EXISTS sources;
        CREATE TABLE pages (
          id TEXT PRIMARY KEY NOT NULL,
          source TEXT NOT NULL,
          kind TEXT NOT NULL,
          date TEXT NOT NULL,
          feeling TEXT,
          created TEXT NOT NULL,
          edited TEXT NOT NULL,
          fields TEXT NOT NULL,
          body TEXT,
          read TEXT -- the \`edited\` its body was read at
        );
        CREATE TABLE sources (
          source TEXT PRIMARY KEY NOT NULL,
          looked TEXT NOT NULL,
          since TEXT NOT NULL
        );
        ${version === 1 ? FROM_VERSION_1 : ''}
        PRAGMA user_version = ${SCHEMA_VERSION};
      `);
    }
    return new TextIndex(db);
  }

  async read(sources: string[]): Promise<JournalTexts> {
    const rows = await this.db.getAllAsync<PageRow>(
      `SELECT * FROM pages WHERE source IN (${marks(sources)}) ORDER BY created`,
      sources,
    );
    const states = await this.states(sources);

    // With several pages for one date, the oldest is the one the app shows.
    const byDate = new Map<string, PageRow>();
    for (const row of rows) {
      const key = `${row.kind}/${row.date}`;
      if (!byDate.has(key)) byDate.set(key, row);
    }

    const unread = [...states.values()]
      .filter(({ since }) => since !== BEGINNING)
      .map(({ since }) => toDateKey(addDays(parseDateKey(since), -1)));
    for (const { source, date, body } of rows) {
      const state = states.get(source);
      if (body === null && state && date >= state.since) unread.push(date);
    }

    return {
      texts: [...byDate.values()].map(({ kind, date, feeling, fields, body }) => ({
        kind,
        date,
        feeling: isFeeling(feeling) ? feeling : null,
        text: joinTexts([fields, body ?? '']),
      })),
      complete: unread.length === 0 && sources.every((source) => states.has(source)),
      unreadUpTo: unread.sort().at(-1) ?? null,
    };
  }

  /**
   * Take note of what changed, then read bodies: changed ones first, and with
   * what is left of `days`, further back than before. One at a time.
   */
  refresh(options: RefreshOptions): Promise<void> {
    const next = this.lastRefresh.then(() => this.catchUp(options));
    this.lastRefresh = next.catch(() => {});
    return next;
  }

  private async catchUp({
    sources,
    readBody,
    days,
    onProgress,
    now = Date.now(),
    paceMs = PACE_MS,
  }: RefreshOptions): Promise<void> {
    const write = this.writer();
    const keys = sources.map(({ key }) => key);
    await write.keepOnly(keys);

    const states = await this.states(keys);
    for (const source of sources) {
      const state = states.get(source.key);
      if (!state) continue;
      const { pages, gone } = await source.changedSince(state.looked);
      await write.list(pages);
      await write.remove(gone);
      await write.state({ ...state, looked: latest([state.looked, ...pages.map(edited)]) });
    }

    const room = days - (await this.due(keys, days)).length;
    let limit = days;
    for (const source of sources) {
      const state = (await this.states([source.key])).get(source.key);
      if (room <= 0 || state?.since === BEGINNING) continue;
      // As far back in weeks as in days.
      const share = source.kind === 'week' ? Math.ceil(room / 7) : room;
      if (source.kind === 'week') limit += share;
      const { pages, more } = await source.before(state?.since ?? null, share);
      await write.list(pages);
      await write.state({
        source: source.key,
        looked: state?.looked ?? latest(pages.map(edited)),
        since: more ? pages[pages.length - 1].date : BEGINNING,
      });
    }

    const due = await this.due(keys, limit);
    for (let i = 0; i < due.length; i += AT_ONCE) {
      const pause = i > 0 && new Promise((resolve) => setTimeout(resolve, paceMs));
      await Promise.all(
        due.slice(i, i + AT_ONCE).map(async (page) => {
          const body = await readBody(page.id);
          if (body === null) await write.remove([page.id]);
          else await write.body(page, body, now);
        }),
      );
      await pause;
      if (!write.isOpen()) return;
      onProgress?.({ done: Math.min(i + AT_ONCE, due.length), total: due.length });
    }
  }

  async clear(): Promise<void> {
    this.generation++;
    await this.db.runAsync('DELETE FROM pages', []);
    await this.db.runAsync('DELETE FROM sources', []);
  }

  /**
   * Writes for something that is about to be read. Once everything is
   * dropped they do nothing, so nothing can arrive late and stay behind.
   */
  writer() {
    const { generation } = this;
    const isOpen = () => generation === this.generation;
    const run = async (sql: string, params: (string | null)[]) => {
      if (isOpen()) await this.db.runAsync(sql, params);
    };
    const list = async (pages: SearchPage[]) => {
      for (const page of pages) {
        await run(
          `INSERT INTO pages (id, source, kind, date, feeling, created, edited, fields)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
              source = excluded.source, kind = excluded.kind, date = excluded.date,
              feeling = excluded.feeling, created = excluded.created,
              edited = excluded.edited, fields = excluded.fields,
              -- Version 1 kept columns and body as one text.
              read = CASE pages.created WHEN '' THEN NULL ELSE pages.read END`,
          [
            page.id,
            page.source,
            page.kind,
            page.date,
            page.feeling,
            page.created,
            page.edited,
            joinTexts(page.columns),
          ],
        );
      }
    };
    const body = ({ id, edited: at }: { id: string; edited: string }, text: string, now: number) =>
      run('UPDATE pages SET body = ?, read = ? WHERE id = ?', [
        bodyText(text),
        now - Date.parse(at) > SETTLING_MS ? at : null,
        id,
      ]);
    return {
      isOpen,
      list,
      body,
      /** A page with its body, as another screen has just read it. */
      page: async (page: SearchPage, text: string, now = Date.now()) => {
        await list([page]);
        await body(page, text, now);
      },
      remove: async (ids: string[]) => {
        for (const id of ids) await run('DELETE FROM pages WHERE id = ?', [id]);
      },
      /** Notion has nothing for this date. */
      removeDate: (source: string, date: string) =>
        run('DELETE FROM pages WHERE source = ? AND date = ?', [source, date]),
      keepOnly: async (sources: string[]) => {
        await run(`DELETE FROM pages WHERE source NOT IN (${marks(sources)})`, sources);
        await run(`DELETE FROM sources WHERE source NOT IN (${marks(sources)})`, sources);
      },
      state: ({ source, looked, since }: SourceRow) =>
        run('INSERT OR REPLACE INTO sources (source, looked, since) VALUES (?, ?, ?)', [
          source,
          looked,
          since,
        ]),
    };
  }

  private async states(sources: string[]): Promise<Map<string, SourceRow>> {
    const rows = await this.db.getAllAsync<SourceRow>(
      `SELECT * FROM sources WHERE source IN (${marks(sources)})`,
      sources,
    );
    return new Map(rows.map((row) => [row.source, row]));
  }

  /** Bodies to read: changed since, or not read yet within the days that are listed. */
  private due(sources: string[], limit: number): Promise<PageRow[]> {
    return this.db.getAllAsync<PageRow>(
      `SELECT pages.* FROM pages JOIN sources USING (source)
        WHERE source IN (${marks(sources)}) AND read IS NOT edited
          AND (body IS NOT NULL OR date >= since)
        ORDER BY date DESC LIMIT ?`,
      [...sources, limit],
    );
  }
}

/**
 * Keep what version 1 has read. It went from the newest day backwards, a few
 * at a time, and didn't note how far it came: look again from just before
 * the last few.
 */
const FROM_VERSION_1 = `
  INSERT INTO pages
    SELECT id, source, kind, date, feeling, '', edited, '', text, edited
      FROM old_pages WHERE edited <> '';
  INSERT INTO sources
    SELECT source, MAX(edited), (
      SELECT date FROM pages AS p WHERE p.source = pages.source
        ORDER BY date LIMIT 1 OFFSET ${AT_ONCE}
    ) AS since
      FROM pages GROUP BY source HAVING COUNT(*) > ${AT_ONCE};
  DROP TABLE old_pages;
`;

export type TextWriter = ReturnType<TextIndex['writer']>;

const marks = (values: string[]) => values.map(() => '?').join(', ');
const edited = (page: SearchPage) => page.edited;
const latest = (times: string[]) => times.reduce((a, b) => (a > b ? a : b), '');
