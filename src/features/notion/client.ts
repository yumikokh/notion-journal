/**
 * Thin Notion REST client that runs on the device.
 *
 * Every user talks to Notion with their own credentials (kept in the
 * Keychain, see token-store.ts), so no server ever holds other people's
 * tokens and the app keeps working without a backend.
 *
 * Uses API `2026-03-11`: queries go through data sources, and page bodies
 * are read as markdown. Bodies are only ever appended to — the app never
 * rewrites what the user (or anything else) put on the page.
 */

const NOTION_VERSION = '2026-03-11';
const NOTION_BASE = 'https://api.notion.com/v1';
const REQUEST_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 90_000;
/** Notion says how long to wait on 429; anything longer is left to the caller. */
const MAX_RATE_LIMIT_WAIT_MS = 10_000;
const MAX_RATE_LIMIT_RETRIES = 2;

/** Notion answered, but with an error status. */
export class NotionApiError extends Error {
  constructor(
    readonly op: string,
    readonly status: number,
    readonly code: string,
    readonly detail: string,
  ) {
    super(`Notion ${op} failed (${status} ${code}): ${detail}`);
    this.name = 'NotionApiError';
  }
}

/** No usable answer: offline, timed out, or the connection dropped. */
export class NotionNetworkError extends Error {
  constructor(op: string, cause: unknown) {
    super(`Notion ${op}: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = 'NotionNetworkError';
  }
}

/** Where requests go. Dev builds can point at a local mock server. */
export function notionApiBase(): string {
  const override = process.env.EXPO_PUBLIC_NOTION_API_BASE;
  return __DEV__ && override ? override.replace(/\/$/, '') : NOTION_BASE;
}

export type NotionClientOptions = {
  token: string;
  fetch?: typeof fetch;
  baseUrl?: string;
  sleep?: (ms: number) => Promise<void>;
  /** Called once on 401; returns a fresh token to retry with, or null. */
  onUnauthorized?: () => Promise<string | null>;
};

export type QueryResult<T> = {
  results: T[];
  has_more?: boolean;
  next_cursor?: string | null;
};

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: Record<string, unknown>;
};

export class NotionClient {
  private token: string;
  private readonly fetchImpl: typeof fetch;
  private readonly baseUrl: string;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly onUnauthorized?: () => Promise<string | null>;

  constructor(options: NotionClientOptions) {
    this.token = options.token;
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.baseUrl = options.baseUrl ?? notionApiBase();
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.onUnauthorized = options.onUnauthorized;
  }

  // --- Endpoints ------------------------------------------------------------

  /** The bot behind the token — cheapest way to check that a token works. */
  getMe<T>(): Promise<T> {
    return this.request('get me', '/users/me');
  }

  queryDataSource<T>(
    dataSourceId: string,
    options: { filter?: unknown; sorts?: unknown[]; pageSize?: number; startCursor?: string } = {},
  ): Promise<QueryResult<T>> {
    const body: Record<string, unknown> = { page_size: options.pageSize ?? 100 };
    if (options.filter) body.filter = options.filter;
    if (options.sorts) body.sorts = options.sorts;
    if (options.startCursor) body.start_cursor = options.startCursor;
    return this.request('query data source', `/data_sources/${dataSourceId}/query`, {
      method: 'POST',
      body,
    });
  }

  getDataSource<T>(dataSourceId: string): Promise<T> {
    return this.request('get data source', `/data_sources/${dataSourceId}`);
  }

  search<T>(
    objectType: 'page' | 'data_source',
    options: { pageSize?: number; startCursor?: string } = {},
  ): Promise<QueryResult<T>> {
    const body: Record<string, unknown> = {
      page_size: options.pageSize ?? 100,
      filter: { property: 'object', value: objectType },
    };
    if (options.startCursor) body.start_cursor = options.startCursor;
    return this.request('search', '/search', { method: 'POST', body });
  }

  createDatabase<T>(body: Record<string, unknown>): Promise<T> {
    return this.request('create database', '/databases', { method: 'POST', body });
  }

  getPage<T>(pageId: string): Promise<T> {
    return this.request('get page', `/pages/${pageId}`);
  }

  createPage<T>(dataSourceId: string, properties: Record<string, unknown>): Promise<T> {
    return this.request('create page', '/pages', {
      method: 'POST',
      body: {
        parent: { type: 'data_source_id', data_source_id: dataSourceId },
        properties,
      },
    });
  }

  updatePage<T>(pageId: string, body: Record<string, unknown>): Promise<T> {
    return this.request('update page', `/pages/${pageId}`, { method: 'PATCH', body });
  }

  getPageMarkdown(pageId: string): Promise<{ markdown: string }> {
    return this.request('get page markdown', `/pages/${pageId}/markdown`);
  }

  /** Append blocks to the end of a page (or block). Existing blocks are untouched. */
  appendBlocks<T>(blockId: string, children: unknown[]): Promise<T> {
    return this.request('append blocks', `/blocks/${blockId}/children`, {
      method: 'PATCH',
      body: { children },
    });
  }

  createFileUpload(): Promise<{ id: string }> {
    return this.request('create file upload', '/file_uploads', {
      method: 'POST',
      body: { mode: 'single_part' },
    });
  }

  /**
   * Send the bytes of a single-part upload. The multipart body is assembled
   * by hand because Expo's `fetch` rejects React Native's `{ uri }` form
   * parts, and the only other part type it takes is a Blob — which React
   * Native can't build from raw bytes.
   */
  async sendFileUpload(
    uploadId: string,
    file: { bytes: Uint8Array; filename: string; mimeType: string },
  ): Promise<void> {
    const boundary = `----nikki${Date.now().toString(16)}`;
    await this.send(
      'send file upload',
      `/file_uploads/${uploadId}/send`,
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
        // The DOM lib types BodyInit without plain Uint8Array views.
        body: buildMultipartBody(boundary, file) as unknown as BodyInit,
      },
      UPLOAD_TIMEOUT_MS,
    );
  }

  // --- Transport ------------------------------------------------------------

  private async request<T>(op: string, path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body } = options;
    const res = await this.send(op, path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return (await res.json()) as T;
  }

  private async send(
    op: string,
    path: string,
    init: { method: string; headers: Record<string, string>; body?: BodyInit },
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<Response> {
    let refreshed = false;
    for (let rateLimitRetries = 0; ; ) {
      const res = await this.fetchOnce(op, path, init, timeoutMs);
      if (res.ok) return res;

      if (res.status === 401 && !refreshed && this.onUnauthorized) {
        refreshed = true;
        const token = await this.onUnauthorized();
        if (token) {
          this.token = token;
          continue;
        }
      }

      // 429 (and Notion's 529 overload) mean the request was refused before
      // doing anything, so repeating it is safe even for writes.
      if ((res.status === 429 || res.status === 529) && rateLimitRetries < MAX_RATE_LIMIT_RETRIES) {
        const waitMs = Number(res.headers.get('Retry-After') ?? '1') * 1000;
        if (waitMs <= MAX_RATE_LIMIT_WAIT_MS) {
          rateLimitRetries++;
          await this.sleep(waitMs);
          continue;
        }
      }

      throw await toApiError(op, res);
    }
  }

  private async fetchOnce(
    op: string,
    path: string,
    init: { method: string; headers: Record<string, string>; body?: BodyInit },
    timeoutMs: number,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          ...init.headers,
          Authorization: `Bearer ${this.token}`,
          'Notion-Version': NOTION_VERSION,
        },
        signal: controller.signal,
      });
    } catch (err) {
      throw new NotionNetworkError(op, err);
    } finally {
      clearTimeout(timer);
    }
  }
}

async function toApiError(op: string, res: Response): Promise<NotionApiError> {
  const text = await res.text().catch(() => '');
  try {
    const parsed = JSON.parse(text) as { code?: string; message?: string };
    return new NotionApiError(op, res.status, parsed.code ?? 'unknown', parsed.message ?? text);
  } catch {
    return new NotionApiError(op, res.status, 'unknown', text.slice(0, 200));
  }
}

/** Assemble a one-file multipart/form-data body. Exported for tests. */
export function buildMultipartBody(
  boundary: string,
  file: { bytes: Uint8Array; filename: string; mimeType: string },
): Uint8Array {
  const encoder = new TextEncoder();
  const head = encoder.encode(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${encodeURIComponent(file.filename)}"\r\n` +
      `Content-Type: ${file.mimeType}\r\n\r\n`,
  );
  const tail = encoder.encode(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(head.length + file.bytes.length + tail.length);
  body.set(head, 0);
  body.set(file.bytes, head.length);
  body.set(tail, head.length + file.bytes.length);
  return body;
}

/** Fetch every page of a data source query, up to `maxPages` requests. */
export async function queryAll<T>(
  client: NotionClient,
  dataSourceId: string,
  options: { filter?: unknown; sorts?: unknown[] },
  maxPages = 10,
): Promise<T[]> {
  const all: T[] = [];
  let startCursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await client.queryDataSource<T>(dataSourceId, { ...options, startCursor });
    all.push(...(page.results ?? []));
    if (!page.has_more || !page.next_cursor) break;
    startCursor = page.next_cursor;
  }
  return all;
}
