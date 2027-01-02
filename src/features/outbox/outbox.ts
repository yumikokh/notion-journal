/**
 * The outbox: every write goes here first, is saved on the device, and is
 * delivered to Notion in the background. Writing therefore never waits for
 * (or fails because of) the network, and there is nothing for the user to
 * save. An operation leaves the outbox only once Notion has accepted it.
 *
 * This file is the queue itself, free of React Native and Notion so its
 * rules can be tested directly; see `instance.ts` for the wiring.
 */

import type { DayPatch } from '@/features/notion/mapping';
import type { ReflectionFields } from '@/features/reflect/weekly-reflection';
import type { Post } from '@/features/today/post';

type OperationBase = {
  id: string;
  createdAt: string; // ISO 8601
  /** Deliveries started so far, counted before each one goes out. */
  attempts: number;
  /** Why the last delivery failed; null while none has. */
  error: string | null;
  /** Notion refused it as it stands, so retrying on a timer is pointless. */
  rejected: boolean;
};

export type PostOperation = OperationBase & { kind: 'post'; date: string; post: Post };
export type DayOperation = OperationBase & { kind: 'day'; date: string; patch: DayPatch };
export type ReflectionOperation = OperationBase & {
  kind: 'reflection';
  weekStart: string;
  weekEnd: string;
  /** Only what the user changed, so nothing else in Notion is overwritten. */
  fields: Partial<ReflectionFields>;
  summary: string;
};
export type Operation = PostOperation | DayOperation | ReflectionOperation;

export type OutboxState = {
  operations: Operation[];
  /** Notion no longer accepts the credentials; nothing is sent until reconnected. */
  needsReconnect: boolean;
};

/**
 * What a failed delivery means for the queue:
 *   offline   – nothing gets through; stop and try again later
 *   auth      – credentials refused; stop until the user reconnects
 *   rejected  – this one operation is unacceptable; go on with the others
 */
export type FailureKind = 'offline' | 'auth' | 'rejected';

export type OutboxDeps = {
  storage: { load(): Promise<string | null>; save(value: string): Promise<void> };
  deliver(operation: Operation): Promise<void>;
  classify(error: unknown): FailureKind;
  /** The same failure in words for the user. */
  describe(error: unknown): string;
  /** Run `callback` after `ms`; returns a cancel function. */
  schedule(callback: () => void, ms: number): () => void;
  newId(): string;
};

const FIRST_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;

type Listener = () => void;

export class Outbox {
  private state: OutboxState = { operations: [], needsReconnect: false };
  private readonly listeners = new Set<Listener>();
  private readonly loaded: Promise<void>;
  private saving: Promise<void> = Promise.resolve();
  private flushing: Promise<void> | null = null;
  private inFlightId: string | null = null;
  private retryMs = FIRST_RETRY_MS;
  private cancelRetry: (() => void) | null = null;

  constructor(private readonly deps: OutboxDeps) {
    this.loaded = this.load();
  }

  // --- Reading --------------------------------------------------------------

  getState = (): OutboxState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  // --- Writing --------------------------------------------------------------

  addPost(date: string, post: Post): Promise<void> {
    return this.add({ ...this.base(), kind: 'post', date, post });
  }

  /** Change day-level fields; waiting changes to the same day are merged. */
  patchDay(date: string, patch: DayPatch): Promise<void> {
    const waiting = this.state.operations.find(
      (op): op is DayOperation =>
        op.kind === 'day' && op.date === date && op.id !== this.inFlightId,
    );
    if (!waiting) return this.add({ ...this.base(), kind: 'day', date, patch });
    return this.replace(waiting, {
      ...waiting,
      patch: {
        ...waiting.patch,
        ...patch,
        ...(waiting.patch.habits || patch.habits
          ? { habits: { ...waiting.patch.habits, ...patch.habits } }
          : {}),
      },
      rejected: false,
    });
  }

  /** Save a week's reflection; waiting saves for the same week are merged. */
  saveReflection(input: {
    weekStart: string;
    weekEnd: string;
    fields: Partial<ReflectionFields>;
    summary: string;
  }): Promise<void> {
    const waiting = this.state.operations.find(
      (op): op is ReflectionOperation =>
        op.kind === 'reflection' && op.weekStart === input.weekStart && op.id !== this.inFlightId,
    );
    if (!waiting) return this.add({ ...this.base(), kind: 'reflection', ...input });
    return this.replace(waiting, {
      ...waiting,
      fields: { ...waiting.fields, ...input.fields },
      summary: input.summary || waiting.summary,
      rejected: false,
    });
  }

  /** Throw away an operation the user no longer wants sent. */
  async discard(id: string): Promise<void> {
    await this.loaded;
    if (id === this.inFlightId) return; // too late, it is on its way
    this.setOperations(this.state.operations.filter((op) => op.id !== id));
    await this.save();
  }

  // --- Delivery -------------------------------------------------------------

  /**
   * Deliver everything that is waiting, in order. `retryAll` also retries
   * what Notion refused before (the user may have fixed it in the meantime)
   * and tries again after a reconnect.
   */
  flush(options: { retryAll?: boolean } = {}): Promise<void> {
    if (options.retryAll) {
      this.setState({
        needsReconnect: false,
        operations: this.state.operations.map((op) =>
          op.rejected ? { ...op, rejected: false } : op,
        ),
      });
    }
    this.flushing ??= this.run().finally(() => {
      this.flushing = null;
      // Something may have been added just as the run was wrapping up.
      if (this.hasDeliverable() && !this.cancelRetry) void this.flush();
    });
    return this.flushing;
  }

  private hasDeliverable(): boolean {
    return !this.state.needsReconnect && this.state.operations.some((op) => !op.rejected);
  }

  private async run(): Promise<void> {
    await this.loaded;
    this.cancelRetry?.();
    this.cancelRetry = null;

    for (;;) {
      const next = this.state.operations.find((op) => !op.rejected);
      if (!next || this.state.needsReconnect) return;

      // Marked before anything else so later edits don't merge into it.
      this.inFlightId = next.id;
      const sending = { ...next, attempts: next.attempts + 1 };
      try {
        // On disk before it goes out: if the app dies mid-request, the next
        // launch must know this may already have reached Notion.
        await this.replaceQuietly(next.id, sending);
        await this.deps.deliver(sending);
        this.setOperations(this.state.operations.filter((op) => op.id !== next.id));
        this.retryMs = FIRST_RETRY_MS;
        await this.save();
      } catch (error) {
        const kind = this.deps.classify(error);
        const message = this.deps.describe(error);
        this.setOperations(
          this.state.operations.map((op) =>
            op.id === next.id ? { ...sending, error: message, rejected: kind === 'rejected' } : op,
          ),
        );
        await this.save();
        if (kind === 'auth') {
          this.setState({ ...this.state, needsReconnect: true });
          return;
        }
        if (kind === 'offline') {
          this.scheduleRetry();
          return;
        }
      } finally {
        this.inFlightId = null;
      }
    }
  }

  private scheduleRetry(): void {
    this.cancelRetry = this.deps.schedule(() => void this.flush(), this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, MAX_RETRY_MS);
  }

  // --- State ----------------------------------------------------------------

  private base(): OperationBase {
    return {
      id: this.deps.newId(),
      createdAt: new Date().toISOString(),
      attempts: 0,
      error: null,
      rejected: false,
    };
  }

  /** Shown immediately, then saved, then sent; resolves once it is saved. */
  private async add(operation: Operation): Promise<void> {
    this.setOperations([...this.state.operations, operation]);
    await this.loaded;
    await this.save();
    void this.flush();
  }

  private async replace(previous: Operation, next: Operation): Promise<void> {
    await this.replaceQuietly(previous.id, next);
    void this.flush();
  }

  private replaceQuietly(id: string, next: Operation): Promise<void> {
    this.setOperations(this.state.operations.map((op) => (op.id === id ? next : op)));
    return this.save();
  }

  private setOperations(operations: Operation[]): void {
    this.setState({ ...this.state, operations });
  }

  private setState(next: OutboxState): void {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }

  private async load(): Promise<void> {
    let stored: Operation[] = [];
    try {
      const raw = await this.deps.storage.load();
      if (raw) stored = JSON.parse(raw) as Operation[];
    } catch {
      // Unreadable queue: nothing can be recovered from it.
    }
    // Anything written while loading comes after what was already waiting.
    if (stored.length > 0) this.setOperations([...stored, ...this.state.operations]);
  }

  /** Saves run one after another so an older state can't overwrite a newer one. */
  private save(): Promise<void> {
    this.saving = this.saving
      .catch(() => undefined)
      .then(() => this.deps.storage.save(JSON.stringify(this.state.operations)));
    return this.saving;
  }
}
