/**
 * An in-memory Notion, strict about the things the app has to get right:
 * unknown columns, deleted pages and bad tokens are refused with the same
 * errors as the real API. Used as `fetch` in tests, and behind
 * `scripts/mock-notion.ts` to run the app without a Notion account.
 *
 * Imports nothing, so plain Node can run it too.
 */

type Json = Record<string, unknown>;
type Property = Json & { type: string };
type Schema = Record<string, Property>;

type FakeSource = { id: string; databaseId: string; title: string; properties: Schema };
type FakePage = {
  id: string;
  sourceId: string | null;
  title: string;
  properties: Record<string, unknown>;
  body: string[];
  cover: unknown;
  icon: unknown;
  inTrash: boolean;
  createdAt: number;
  editedAt: number;
};

export type FakeRequest = { method: string; path: string; body: Json | null };
type FakeReply = { status: number; json: unknown; headers?: Record<string, string> };

export class FakeNotion {
  token = 'secret-ok';
  workspaceName: string | null = 'テスト用ワークスペース';
  readonly sources = new Map<string, FakeSource>();
  readonly pages = new Map<string, FakePage>();
  /** Everything received, for asserting on what the app sends. */
  readonly requests: FakeRequest[] = [];
  /** Replies handed out before normal processing: failures to simulate. */
  readonly nextReplies: (FakeReply | 'offline' | 'lose-reply')[] = [];
  private counter = 0;

  private nextId(prefix: string): string {
    return `${prefix}-${++this.counter}`;
  }

  // --- Setting the scene ----------------------------------------------------

  addSource(title: string, properties: Schema): string {
    const id = this.nextId('ds');
    this.sources.set(id, { id, databaseId: this.nextId('db'), title, properties });
    return id;
  }

  addPage(
    sourceId: string | null,
    properties: Record<string, unknown> = {},
    options: { title?: string; body?: string[]; icon?: unknown; cover?: unknown } = {},
  ): string {
    const id = this.nextId('page');
    const now = ++this.counter;
    this.pages.set(id, {
      id,
      sourceId,
      title: options.title ?? '',
      properties: { ...properties },
      body: options.body ?? [],
      cover: options.cover ?? null,
      icon: options.icon ?? null,
      inTrash: false,
      createdAt: now,
      editedAt: now,
    });
    return id;
  }

  pagesOf(sourceId: string): FakePage[] {
    return [...this.pages.values()].filter((p) => p.sourceId === sourceId && !p.inTrash);
  }

  bodyOf(pageId: string): string {
    return this.pages.get(pageId)?.body.join('\n') ?? '';
  }

  /** Requests that could have changed something. */
  writes(): FakeRequest[] {
    return this.requests.filter(
      ({ method, path }) => method !== 'GET' && !path.endsWith('/query') && path !== '/search',
    );
  }

  // --- As `fetch` -----------------------------------------------------------

  readonly fetch = (async (input: unknown, init: Json = {}) => {
    const url = String(input);
    const path = url.replace(/^https?:\/\/[^/]+(\/v1)?/, '');
    const headers = (init.headers ?? {}) as Record<string, string>;
    const isJson = headers['Content-Type'] === 'application/json';
    const planned = this.nextReplies.shift();
    if (planned === 'offline') throw new TypeError('Network request failed');
    const reply =
      planned && planned !== 'lose-reply'
        ? planned
        : this.handle({
            method: String(init.method ?? 'GET'),
            path,
            body: isJson ? (JSON.parse(String(init.body)) as Json) : null,
            token: (headers.Authorization ?? '').replace('Bearer ', ''),
          });
    if (planned === 'lose-reply') throw new TypeError('The network connection was lost');
    const text = JSON.stringify(reply.json);
    return {
      ok: reply.status < 400,
      status: reply.status,
      headers: { get: (name: string) => reply.headers?.[name] ?? null },
      json: async () => JSON.parse(text) as unknown,
      text: async () => text,
    };
  }) as unknown as typeof fetch;

  // --- The API --------------------------------------------------------------

  handle(request: FakeRequest & { token: string }): FakeReply {
    const { method, path, token } = request;
    const body = request.body ?? {};
    this.requests.push({ method, path, body: request.body });
    if (token !== this.token) return error(401, 'unauthorized', 'API token is invalid.');

    const [resource, id = '', sub] = path.split('?')[0].split('/').filter(Boolean);
    if (path === '/users/me') {
      return ok({ object: 'user', type: 'bot', bot: { workspace_name: this.workspaceName } });
    }
    if (path === '/search') return this.search(body);
    if (path === '/databases') return this.createDatabase(body);
    if (path === '/file_uploads') return ok({ id: this.nextId('upload') });
    if (resource === 'file_uploads' && sub === 'send') return ok({ id, status: 'uploaded' });
    if (resource === 'data_sources') {
      const source = this.sources.get(id);
      if (!source) return notFound(id);
      return sub === 'query' ? this.query(source, body) : ok(this.sourceJson(source));
    }
    if (path === '/pages') return this.createPage(body);
    if (resource === 'pages' || resource === 'blocks') {
      const page = this.pages.get(id);
      if (!page) return notFound(id);
      if (sub === 'markdown') return ok({ object: 'page_markdown', id, markdown: this.bodyOf(id) });
      if (method === 'GET') return ok(this.pageJson(page));
      if (page.inTrash) {
        return error(400, 'validation_error', "Can't edit block that is archived.");
      }
      if (sub === 'children') return this.append(page, body);
      return this.updatePage(page, body);
    }
    return error(400, 'invalid_request_url', `Invalid request URL: ${method} ${path}`);
  }

  private search(body: Json): FakeReply {
    const type = (body.filter as Json | undefined)?.value;
    const results =
      type === 'data_source'
        ? [...this.sources.values()].map((source) => this.sourceJson(source))
        : [...this.pages.values()].filter((p) => !p.inTrash).map((page) => this.pageJson(page));
    return paged(results, body);
  }

  private createDatabase(body: Json): FakeReply {
    const properties = ((body.initial_data_source as Json | undefined)?.properties ??
      {}) as Record<string, Json>;
    if (!Object.values(properties).some((p) => 'title' in p)) {
      return error(400, 'validation_error', 'Title is not provided');
    }
    const title = plain(body.title);
    const id = this.addSource(
      title,
      Object.fromEntries(
        Object.entries(properties).map(([name, config]) => {
          const type = String(config.type ?? Object.keys(config)[0]);
          return [name, { ...config, type }];
        }),
      ),
    );
    const source = this.sources.get(id)!;
    for (const property of Object.values(source.properties)) {
      if (property.type === 'status') property.status = defaultStatus();
      const relation = property.relation as Json | undefined;
      if (relation && 'dual_property' in relation) {
        const other = this.sources.get(String(relation.data_source_id));
        if (!other) return error(400, 'validation_error', 'Related data source not found');
        other.properties[title] = { type: 'relation', relation: { data_source_id: id } };
      }
    }
    return ok({ object: 'database', id: source.databaseId, data_sources: [{ id, name: title }] });
  }

  private query(source: FakeSource, body: Json): FakeReply {
    const unknown = unknownColumn(body.filter, source.properties);
    if (unknown) {
      return error(400, 'validation_error', `Could not find property with name or id: ${unknown}`);
    }
    const pages = this.pagesOf(source.id).filter((page) => matches(page, body.filter));
    for (const sort of ((body.sorts ?? []) as Json[]).slice().reverse()) {
      const direction = sort.direction === 'descending' ? -1 : 1;
      const key = (page: FakePage): string | number =>
        sort.timestamp === 'created_time'
          ? page.createdAt
          : sort.timestamp === 'last_edited_time'
            ? page.editedAt
            : (dateOf(page, String(sort.property)) ?? '');
      pages.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) * direction);
    }
    return paged(
      pages.map((page) => this.pageJson(page)),
      body,
    );
  }

  private createPage(body: Json): FakeReply {
    const parent = (body.parent ?? {}) as Json;
    const source = this.sources.get(String(parent.data_source_id));
    if (!source) return notFound(String(parent.data_source_id));
    const properties = { ...((body.properties ?? {}) as Record<string, unknown>) };
    const refused = this.checkProperties(source, properties);
    if (refused) return refused;
    const title = plain((properties.title as Json | undefined)?.title);
    delete properties.title;
    const id = this.addPage(source.id, properties, { title });
    return ok(this.pageJson(this.pages.get(id)!));
  }

  private updatePage(page: FakePage, body: Json): FakeReply {
    const properties = (body.properties ?? {}) as Record<string, unknown>;
    const source = page.sourceId ? this.sources.get(page.sourceId) : undefined;
    const refused = source && this.checkProperties(source, properties);
    if (refused) return refused;
    page.properties = { ...page.properties, ...properties };
    if ('cover' in body) page.cover = body.cover;
    if (body.in_trash === true) page.inTrash = true;
    page.editedAt = ++this.counter;
    return ok(this.pageJson(page));
  }

  private append(page: FakePage, body: Json): FakeReply {
    const blocks = (body.children ?? []) as Json[];
    page.body.push(...blocks.map(blockToMarkdown));
    page.editedAt = ++this.counter;
    return ok({ object: 'list', results: blocks });
  }

  private checkProperties(source: FakeSource, properties: Record<string, unknown>): FakeReply | null {
    const unknown = Object.keys(properties).find(
      (name) => name !== 'title' && !(name in source.properties),
    );
    return unknown
      ? error(400, 'validation_error', `${unknown} is not a property that exists.`)
      : null;
  }

  private sourceJson(source: FakeSource): Json {
    return {
      object: 'data_source',
      id: source.id,
      title: [{ plain_text: source.title }],
      parent: { type: 'database_id', database_id: source.databaseId },
      properties: Object.fromEntries(
        Object.entries(source.properties).map(([name, property]) => [
          name,
          { id: name, name, ...property },
        ]),
      ),
    };
  }

  private pageJson(page: FakePage): Json {
    const source = page.sourceId ? this.sources.get(page.sourceId) : undefined;
    const properties: Json = {};
    for (const [name, { type }] of Object.entries(source?.properties ?? { title: { type: 'title' } })) {
      properties[name] =
        type === 'title'
          ? { type, title: page.title ? [{ plain_text: page.title }] : [] }
          : { type, [type]: readBack(type, page.properties[name]) };
    }
    return {
      object: 'page',
      id: page.id,
      parent: page.sourceId
        ? { type: 'data_source_id', data_source_id: page.sourceId }
        : { type: 'workspace', workspace: true },
      in_trash: page.inTrash,
      created_time: timeOf(page.createdAt),
      last_edited_time: timeOf(page.editedAt),
      icon: page.icon,
      cover: page.cover,
      properties,
    };
  }
}

/** Every change is a minute after the one before, starting here. */
const EPOCH = Date.UTC(2026, 0, 1);
const timeOf = (change: number) => new Date(EPOCH + change * 60_000).toISOString();

// --- Helpers ----------------------------------------------------------------

function ok(json: unknown): FakeReply {
  return { status: 200, json };
}

function error(status: number, code: string, message: string): FakeReply {
  return { status, json: { object: 'error', status, code, message } };
}

function notFound(id: string): FakeReply {
  return error(404, 'object_not_found', `Could not find object with ID: ${id}.`);
}

function paged(results: unknown[], body: Json): FakeReply {
  const start = Number(body.start_cursor ?? 0);
  const end = start + Number(body.page_size ?? 100);
  const more = end < results.length;
  return ok({
    object: 'list',
    results: results.slice(start, end),
    has_more: more,
    next_cursor: more ? String(end) : null,
  });
}

function plain(richText: unknown): string {
  return ((richText ?? []) as { plain_text?: string; text?: { content: string } }[])
    .map((item) => item.text?.content ?? item.plain_text ?? '')
    .join('');
}

/** What was written, in the shape Notion returns it. */
function readBack(type: string, written: unknown): unknown {
  const value = (written as Json | undefined)?.[type];
  if (type === 'rich_text') return plain(value) ? [{ plain_text: plain(value) }] : [];
  if (type === 'checkbox') return value ?? false;
  if (type === 'relation') return value ?? [];
  if (type === 'select' && value) return { color: 'default', ...(value as Json) };
  return value ?? null;
}

function defaultStatus(): Json {
  return {
    options: [
      { id: 'todo', name: 'Not started' },
      { id: 'doing', name: 'In progress' },
      { id: 'done', name: 'Done' },
    ],
    groups: [
      { name: 'To-do', option_ids: ['todo'] },
      { name: 'In progress', option_ids: ['doing'] },
      { name: 'Complete', option_ids: ['done'] },
    ],
  };
}

function dateOf(page: FakePage, name: string): string | null {
  const property = page.properties[name] as { date?: { start: string } | null } | undefined;
  return property?.date?.start ?? null;
}

function unknownColumn(filter: unknown, schema: Schema): string | null {
  if (!filter) return null;
  const f = filter as Json;
  for (const part of [...((f.and ?? []) as unknown[]), ...((f.or ?? []) as unknown[])]) {
    const unknown = unknownColumn(part, schema);
    if (unknown) return unknown;
  }
  return typeof f.property === 'string' && !(f.property in schema) ? f.property : null;
}

function matches(page: FakePage, filter: unknown): boolean {
  if (!filter) return true;
  const f = filter as Json;
  if (Array.isArray(f.and)) return f.and.every((part) => matches(page, part));
  if (Array.isArray(f.or)) return f.or.some((part) => matches(page, part));
  if (f.timestamp === 'last_edited_time') {
    return timeOf(page.editedAt) >= String((f.last_edited_time as Json).on_or_after);
  }
  const name = String(f.property);
  if (f.rich_text) {
    const value = plain((page.properties[name] as Json | undefined)?.rich_text);
    return value.includes(String((f.rich_text as Json).contains));
  }
  if (f.date) {
    const date = dateOf(page, name);
    const test = f.date as Record<string, string | boolean>;
    if ('is_not_empty' in test) return date !== null;
    if (date === null) return false;
    if ('equals' in test) return date.slice(0, 10) === test.equals;
    if ('on_or_after' in test) return date >= String(test.on_or_after);
    if ('before' in test) return date < String(test.before);
  }
  for (const type of ['select', 'status', 'checkbox']) {
    if (!f[type]) continue;
    const value = (page.properties[name] as Json | undefined)?.[type];
    const wanted = (f[type] as Json).equals;
    return type === 'checkbox'
      ? (value ?? false) === wanted
      : (value as { name?: string } | null | undefined)?.name === wanted;
  }
  throw new Error(`FakeNotion can't filter by ${JSON.stringify(filter)}`);
}

/** Notion's markdown export, for the blocks the app writes. */
function blockToMarkdown(block: Json): string {
  const type = String(block.type);
  const items = ((block[type] as Json).rich_text ?? []) as {
    text: { content: string };
    annotations?: { bold?: boolean };
  }[];
  const text = items
    .map(({ text: { content }, annotations }) => {
      const escaped = content.replace(/([\\*_`~[\]])/g, '\\$1').replace(/\n/g, '<br />');
      return annotations?.bold ? `**${escaped}**` : escaped;
    })
    .join('');
  return type === 'heading_2' ? `## ${text}` : text;
}
