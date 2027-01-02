/**
 * The journal on this device only: a small SQLite database, plus photos as
 * files. Takes both as interfaces so its rules can be tested in Node.
 *
 * Posts are kept as separate rows (not as page text like in Notion), so
 * they can be corrected and deleted — there is no Notion page to do it in.
 */

import { FEELING_NOTION_COLORS, isFeeling, type Feeling } from '@/features/journal/feelings';
import type { DayPatch } from '@/features/notion/mapping';
import { DEFAULT_HABITS } from '@/features/notion/template';
import type { MonthEntry, TodayEntrySnapshot } from '@/features/notion/types';
import type { WeekRange } from '@/features/reflect/week-range';
import {
  EMPTY_FIELDS,
  type ReflectionFields,
  type WeeklyReflection,
} from '@/features/reflect/weekly-reflection';
import { joinTexts } from '@/features/search/plain-text';
import { appendPostToBody, type Post } from '@/features/today/post';

import type { JournalStore, JournalText, JournalTexts, PhotoFile } from './journal-store';

type SqlValue = string | number | null;

/** The part of expo-sqlite's database this file uses. */
export type Database = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlValue[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
};

/** Photo files, addressed by name: the app's folder moves on every update. */
export type PhotoFiles = {
  save(name: string, bytes: Uint8Array): Promise<void>;
  read(name: string): Promise<Uint8Array>;
  remove(name: string): Promise<void>;
  uri(name: string): string;
};

export type StoredPost = Post & { id: string };

type DayRow = { date: string; feeling: string | null; diary: string; cover: string | null };
type PostRow = { id: string; date: string; time: string; feeling: string | null; text: string };
type HabitRow = { date: string; habit: string; checked: number };
type ReflectionRow = {
  week_start: string;
  week_end: string;
  good: string;
  problem: string;
  try_next: string;
  next_goal: string;
  summary: string;
};

const SCHEMA_VERSION = 1;
const SCHEMA = `
  CREATE TABLE days (
    date TEXT PRIMARY KEY NOT NULL,
    feeling TEXT,
    diary TEXT NOT NULL DEFAULT '',
    cover TEXT
  );
  CREATE TABLE posts (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    feeling TEXT,
    text TEXT NOT NULL
  );
  CREATE INDEX posts_date ON posts (date);
  CREATE TABLE habit_checks (
    date TEXT NOT NULL,
    habit TEXT NOT NULL,
    checked INTEGER NOT NULL,
    PRIMARY KEY (date, habit)
  );
  CREATE TABLE habits (
    name TEXT PRIMARY KEY NOT NULL,
    position INTEGER NOT NULL
  );
  CREATE TABLE reflections (
    week_start TEXT PRIMARY KEY NOT NULL,
    week_end TEXT NOT NULL,
    good TEXT NOT NULL DEFAULT '',
    problem TEXT NOT NULL DEFAULT '',
    try_next TEXT NOT NULL DEFAULT '',
    next_goal TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT ''
  );
`;

function toFeeling(value: string | null): Feeling | null {
  return isFeeling(value) ? value : null;
}

function toPost({ id, time, feeling, text }: PostRow): StoredPost {
  return { id, time, feeling: toFeeling(feeling), text };
}

export class DeviceStore implements JournalStore {
  /** Writes run one at a time: a transaction must not swallow somebody else's write. */
  private writing: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly db: Database,
    private readonly photos: PhotoFiles,
  ) {}

  static async open(db: Database, photos: PhotoFiles): Promise<DeviceStore> {
    const [{ user_version: version }] = await db.getAllAsync<{ user_version: number }>(
      'PRAGMA user_version',
      [],
    );
    if (version < SCHEMA_VERSION) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(SCHEMA);
        for (const [position, name] of DEFAULT_HABITS.entries()) {
          await db.runAsync('INSERT INTO habits (name, position) VALUES (?, ?)', [name, position]);
        }
        await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
      });
    }
    return new DeviceStore(db, photos);
  }

  private write<T>(task: () => Promise<T>): Promise<T> {
    const run = this.writing.then(async () => {
      let result!: T;
      await this.db.withTransactionAsync(async () => {
        result = await task();
      });
      return result;
    });
    this.writing = run.catch(() => undefined);
    return run;
  }

  // --- Days -----------------------------------------------------------------

  async readDay(date: string): Promise<TodayEntrySnapshot> {
    const [entry] = await this.readEntries(date, date);
    const posts = await this.readPosts(date);
    return {
      notionPageId: entry?.pageId ?? null,
      date,
      feeling: toFeeling(entry?.feeling ?? null),
      feelingColor: entry?.feelingColor ?? null,
      icon: null,
      diary: entry?.diary ?? '',
      habits: entry?.habits ?? {},
      taskIds: [],
      bodyMarkdown: posts.reduce(appendPostToBody, ''),
      storedPosts: posts,
      coverUrl: entry?.coverUrl ?? null,
    };
  }

  async readEntries(start: string, end: string): Promise<MonthEntry[]> {
    const days = await this.db.getAllAsync<DayRow>(
      'SELECT * FROM days WHERE date BETWEEN ? AND ? ORDER BY date',
      [start, end],
    );
    const checks = await this.db.getAllAsync<HabitRow>(
      'SELECT * FROM habit_checks WHERE date BETWEEN ? AND ?',
      [start, end],
    );
    const habits = new Map<string, Record<string, boolean>>();
    for (const { date, habit, checked } of checks) {
      habits.set(date, { ...habits.get(date), [habit]: checked === 1 });
    }
    return days.map((day) => {
      const feeling = toFeeling(day.feeling);
      return {
        pageId: day.date,
        date: day.date,
        feeling,
        feelingColor: feeling && FEELING_NOTION_COLORS[feeling],
        icon: null,
        habits: habits.get(day.date) ?? {},
        taskIds: [],
        diary: day.diary,
        coverUrl: day.cover && this.photos.uri(day.cover),
      };
    });
  }

  async readEarliestDate(): Promise<string | null> {
    const [row] = await this.db.getAllAsync<{ date: string | null }>(
      'SELECT MIN(date) AS date FROM days',
      [],
    );
    return row?.date ?? null;
  }

  async readBodies(entries: { date: string }[]): Promise<Record<string, string>> {
    const bodies: Record<string, string> = {};
    for (const { date } of entries) {
      bodies[date] = (await this.readPosts(date)).reduce(appendPostToBody, '');
    }
    return bodies;
  }

  async readPosts(date: string): Promise<StoredPost[]> {
    const rows = await this.db.getAllAsync<PostRow>(
      'SELECT * FROM posts WHERE date = ? ORDER BY seq',
      [date],
    );
    return rows.map(toPost);
  }

  private async ensureDay(date: string): Promise<void> {
    await this.db.runAsync('INSERT OR IGNORE INTO days (date) VALUES (?)', [date]);
  }

  appendPost(date: string, post: Post, { id }: { id: string }): Promise<string> {
    return this.write(async () => {
      await this.ensureDay(date);
      // The id makes a repeated delivery a no-op.
      await this.db.runAsync(
        'INSERT OR IGNORE INTO posts (id, date, time, feeling, text) VALUES (?, ?, ?, ?, ?)',
        [id, date, post.time, post.feeling, post.text],
      );
      return date;
    });
  }

  updatePost(id: string, text: string): Promise<void> {
    return this.write(async () => {
      await this.db.runAsync('UPDATE posts SET text = ? WHERE id = ?', [text, id]);
    });
  }

  /** Delete a post, and the day with it when that was all there was. */
  deletePost(date: string, id: string): Promise<void> {
    return this.write(async () => {
      await this.db.runAsync('DELETE FROM posts WHERE id = ?', [id]);
      // The day's mood is that of its latest post, so it may change with it.
      const posts = await this.readPosts(date);
      const feeling = posts.findLast((post) => post.feeling !== null)?.feeling ?? null;
      await this.db.runAsync('UPDATE days SET feeling = ? WHERE date = ?', [feeling, date]);

      const [day] = await this.readEntries(date, date);
      const hasMore =
        posts.length > 0 ||
        day?.diary.trim() ||
        day?.coverUrl ||
        Object.values(day?.habits ?? {}).some(Boolean);
      if (hasMore) return;
      await this.db.runAsync('DELETE FROM habit_checks WHERE date = ?', [date]);
      await this.db.runAsync('DELETE FROM days WHERE date = ?', [date]);
    });
  }

  updateDay(date: string, patch: DayPatch): Promise<string> {
    return this.write(async () => {
      await this.ensureDay(date);
      if (patch.feeling !== undefined) {
        await this.db.runAsync('UPDATE days SET feeling = ? WHERE date = ?', [patch.feeling, date]);
      }
      if (patch.diary !== undefined) {
        await this.db.runAsync('UPDATE days SET diary = ? WHERE date = ?', [patch.diary, date]);
      }
      for (const [habit, checked] of Object.entries(patch.habits ?? {})) {
        await this.db.runAsync(
          'INSERT OR REPLACE INTO habit_checks (date, habit, checked) VALUES (?, ?, ?)',
          [date, habit, checked ? 1 : 0],
        );
      }
      return date;
    });
  }

  // --- Photos ---------------------------------------------------------------

  private async coverName(date: string): Promise<string | null> {
    const [row] = await this.db.getAllAsync<{ cover: string | null }>(
      'SELECT cover FROM days WHERE date = ?',
      [date],
    );
    return row?.cover ?? null;
  }

  async setCover(date: string, photo: PhotoFile): Promise<string> {
    const previous = await this.coverName(date);
    // A new name every time, or the image cache would keep showing the old photo.
    const name = `${date}-${Date.now()}.jpg`;
    await this.photos.save(name, photo.bytes);
    await this.write(async () => {
      await this.ensureDay(date);
      await this.db.runAsync('UPDATE days SET cover = ? WHERE date = ?', [name, date]);
    });
    if (previous && previous !== name) await this.photos.remove(previous).catch(() => undefined);
    return date;
  }

  async removeCover({ date }: { date: string }): Promise<void> {
    const previous = await this.coverName(date);
    await this.write(async () => {
      await this.db.runAsync('UPDATE days SET cover = NULL WHERE date = ?', [date]);
    });
    if (previous) await this.photos.remove(previous).catch(() => undefined);
  }

  async readCover(date: string): Promise<Uint8Array | null> {
    const name = await this.coverName(date);
    return name === null ? null : this.photos.read(name);
  }

  // --- Reflections ----------------------------------------------------------

  async readReflection(range: WeekRange): Promise<WeeklyReflection | null> {
    const [row] = await this.db.getAllAsync<ReflectionRow>(
      'SELECT * FROM reflections WHERE week_start = ?',
      [range.start],
    );
    if (!row) return null;
    return {
      notionPageId: row.week_start,
      weekStart: row.week_start,
      weekEnd: row.week_end,
      good: row.good,
      problem: row.problem,
      tryNext: row.try_next,
      nextGoal: row.next_goal,
      bodyMarkdown: row.summary,
    };
  }

  /** The Monday of every week that has a reflection. */
  async readReflectionDates(): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ week_start: string }>(
      'SELECT week_start FROM reflections ORDER BY week_start',
      [],
    );
    return rows.map((row) => row.week_start);
  }

  /** A new summary replaces the old one: unlike in Notion, only the app writes it. */
  saveReflection(
    range: WeekRange,
    fields: Partial<ReflectionFields>,
    summary: string,
  ): Promise<string> {
    return this.write(async () => {
      const saved = await this.readReflection(range);
      const next = { ...EMPTY_FIELDS, ...saved, ...fields };
      await this.db.runAsync(
        `INSERT OR REPLACE INTO reflections
          (week_start, week_end, good, problem, try_next, next_goal, summary)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          range.start,
          range.end,
          next.good,
          next.problem,
          next.tryNext,
          next.nextGoal,
          summary.trim() !== '' ? summary : (saved?.bodyMarkdown ?? ''),
        ],
      );
      return range.start;
    });
  }

  // --- Search ---------------------------------------------------------------

  async readTexts(): Promise<JournalTexts> {
    const days = await this.db.getAllAsync<DayRow>('SELECT * FROM days', []);
    const posts = await this.db.getAllAsync<PostRow>('SELECT * FROM posts ORDER BY seq', []);
    const weeks = await this.db.getAllAsync<ReflectionRow>('SELECT * FROM reflections', []);
    const written = new Map<string, string[]>();
    for (const { date, text } of posts) written.set(date, [...(written.get(date) ?? []), text]);
    const texts: JournalText[] = [
      ...days.map((day) => ({
        kind: 'day' as const,
        date: day.date,
        feeling: toFeeling(day.feeling),
        text: joinTexts([day.diary, ...(written.get(day.date) ?? [])]),
      })),
      ...weeks.map((week) => ({
        kind: 'week' as const,
        date: week.week_start,
        feeling: null,
        text: joinTexts([week.good, week.problem, week.try_next, week.next_goal, week.summary]),
      })),
    ];
    return { texts, complete: true, unreadUpTo: null };
  }

  /** The journal is right here, so there is nothing to catch up with. */
  async refreshTexts(): Promise<void> {}

  async findTexts(): Promise<null> {
    return null;
  }

  // --- Habits ---------------------------------------------------------------

  async readHabits(): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ name: string }>(
      'SELECT name FROM habits ORDER BY position',
      [],
    );
    return rows.map((row) => row.name);
  }

  /** Replace the list. Checks of removed habits stay, and return with the habit. */
  saveHabits(names: string[]): Promise<void> {
    return this.write(async () => {
      await this.db.runAsync('DELETE FROM habits', []);
      for (const [position, name] of names.entries()) {
        await this.db.runAsync('INSERT INTO habits (name, position) VALUES (?, ?)', [
          name,
          position,
        ]);
      }
    });
  }
}
