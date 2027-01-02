import { describe, expect, it, jest } from '@jest/globals';

import type { Post } from '@/features/today/post';

import { Outbox, type FailureKind, type Operation } from './outbox';

const DATE = '2026-06-10';
const post = (text: string): Post => ({ time: '10:00', feeling: null, text });

class Failure extends Error {
  constructor(readonly kind: FailureKind) {
    super(kind);
  }
}

let lastId = 0; // unique across restarts, like the real ones

/** An outbox on a pretend device; `answer` decides how each delivery goes. */
function device(disk: { saved: string | null } = { saved: null }) {
  const delivered: Operation[] = [];
  const timers: { callback: () => void; ms: number }[] = [];
  const control = {
    answer: async (_operation: Operation): Promise<void> => {},
  };
  const outbox = new Outbox({
    storage: {
      load: async () => disk.saved,
      save: async (value) => {
        disk.saved = value;
      },
    },
    deliver: async (operation) => {
      await control.answer(operation);
      delivered.push(operation);
    },
    classify: (error) => (error as Failure).kind,
    describe: (error) => (error as Failure).message,
    schedule: (callback, ms) => {
      const timer = { callback, ms };
      timers.push(timer);
      return () => void timers.splice(timers.indexOf(timer), 1);
    },
    newId: () => `op-${++lastId}`,
  });
  const fail = (kind: FailureKind) => {
    control.answer = async () => {
      throw new Failure(kind);
    };
  };
  const recover = () => {
    control.answer = async () => {};
  };
  const onDisk = () => JSON.parse(disk.saved ?? '[]') as Operation[];
  const waiting = () => outbox.getState().operations;
  return { outbox, delivered, timers, control, fail, recover, disk, onDisk, waiting };
}

describe('writing', () => {
  it('is on the device before anything is sent', async () => {
    const { outbox, control, onDisk } = device();
    let savedWhenSent = -1;
    control.answer = async () => {
      savedWhenSent = onDisk().length;
    };
    await outbox.addPost(DATE, post('a'));
    await outbox.flush();
    expect(savedWhenSent).toBe(1);
  });

  it('shows up at once and leaves only when delivered', async () => {
    const { outbox, waiting, onDisk, delivered } = device();
    const listener = jest.fn();
    outbox.subscribe(listener);
    const adding = outbox.addPost(DATE, post('a'));
    expect(waiting()).toHaveLength(1);
    expect(listener).toHaveBeenCalled();
    await adding;
    await outbox.flush();
    expect(waiting()).toEqual([]);
    expect(onDisk()).toEqual([]);
    expect(delivered).toHaveLength(1);
  });

  it('is sent in the order it was written', async () => {
    const { outbox, delivered } = device();
    await Promise.all(['a', 'b', 'c'].map((text) => outbox.addPost(DATE, post(text))));
    await outbox.flush();
    expect(delivered.map((op) => op.kind === 'post' && op.post.text)).toEqual(['a', 'b', 'c']);
  });
});

describe('merging', () => {
  it('sends one update for several changes to a day', async () => {
    const { outbox, fail, recover, delivered, waiting } = device();
    fail('offline');
    await outbox.patchDay(DATE, { feeling: '(^^)', habits: { a: true } });
    await outbox.flush();
    await outbox.patchDay(DATE, { habits: { b: true, a: false } });
    await outbox.patchDay('2026-06-11', { feeling: '(TT)' });
    await outbox.flush();
    expect(waiting()).toHaveLength(2);
    recover();
    await outbox.flush();
    expect(delivered[0]).toMatchObject({
      date: DATE,
      patch: { feeling: '(^^)', habits: { a: false, b: true } },
    });
  });

  it('does not slip a change into an update that is already on its way', async () => {
    const { outbox, control, delivered } = device();
    let release = () => {};
    control.answer = () => new Promise((resolve) => (release = resolve));
    await outbox.patchDay(DATE, { diary: '前' });
    await new Promise(process.nextTick);
    control.answer = async () => {};
    await outbox.patchDay(DATE, { diary: '後' });
    release();
    await outbox.flush();
    expect(delivered.map((op) => op.kind === 'day' && op.patch.diary)).toEqual(['前', '後']);
  });

  it('keeps fields of a reflection that a later save does not mention', async () => {
    const { outbox, fail, waiting } = device();
    fail('offline');
    const week = { weekStart: '2026-06-08', weekEnd: '2026-06-14' };
    await outbox.saveReflection({ ...week, fields: { good: 'a' }, summary: 'まとめ' });
    await outbox.flush();
    await outbox.saveReflection({ ...week, fields: { tryNext: 'b' }, summary: '' });
    expect(waiting()).toMatchObject([{ fields: { good: 'a', tryNext: 'b' }, summary: 'まとめ' }]);
  });
});

describe('when delivery fails', () => {
  it('keeps everything while offline and tries again, less and less often', async () => {
    const { outbox, fail, recover, timers, waiting, delivered } = device();
    fail('offline');
    await outbox.addPost(DATE, post('a'));
    await outbox.flush();
    expect(waiting()).toMatchObject([{ attempts: 1, error: 'offline', rejected: false }]);
    const first = timers[0];
    first.callback();
    await outbox.flush();
    expect(timers.at(-1)!.ms).toBeGreaterThan(first.ms);

    recover();
    timers.at(-1)!.callback();
    await outbox.flush();
    expect(delivered).toHaveLength(1);
    expect(waiting()).toEqual([]);
  });

  it('counts the attempt before sending, so a crash cannot cause a duplicate', async () => {
    const { outbox, control, onDisk } = device();
    let attemptsOnDisk = 0;
    control.answer = async () => {
      attemptsOnDisk = onDisk()[0].attempts;
    };
    await outbox.addPost(DATE, post('a'));
    await outbox.flush();
    expect(attemptsOnDisk).toBe(1);
  });

  it('sets a refused write aside without holding up the rest', async () => {
    const { outbox, control, delivered, waiting } = device();
    control.answer = async (op) => {
      if (op.kind === 'day') throw new Failure('rejected');
    };
    await outbox.patchDay(DATE, { diary: 'x' });
    await outbox.addPost(DATE, post('a'));
    await outbox.flush();
    expect(delivered.map((op) => op.kind)).toEqual(['post']);
    expect(waiting()).toMatchObject([{ kind: 'day', rejected: true }]);

    control.answer = async () => {};
    await outbox.flush();
    expect(waiting()).toHaveLength(1);
    await outbox.flush({ retryAll: true });
    expect(waiting()).toEqual([]);
  });

  it('stops when the credentials are refused, until reconnected', async () => {
    const { outbox, fail, recover, delivered, waiting } = device();
    fail('auth');
    await outbox.addPost(DATE, post('a'));
    await outbox.flush();
    expect(outbox.getState().needsReconnect).toBe(true);
    recover();
    await outbox.addPost(DATE, post('b'));
    await outbox.flush();
    expect(delivered).toEqual([]);
    expect(waiting()).toHaveLength(2);
    await outbox.flush({ retryAll: true });
    expect(delivered).toHaveLength(2);
    expect(outbox.getState().needsReconnect).toBe(false);
  });

  it('can be told to forget a write', async () => {
    const { outbox, fail, waiting, onDisk } = device();
    fail('rejected');
    await outbox.addPost(DATE, post('a'));
    await outbox.flush();
    await outbox.discard(waiting()[0].id);
    expect(waiting()).toEqual([]);
    expect(onDisk()).toEqual([]);
  });
});

describe('after a restart', () => {
  it('picks up what was left, ahead of anything new', async () => {
    const before = device();
    before.fail('offline');
    await before.outbox.addPost(DATE, post('前'));
    await before.outbox.flush();

    const after = device(before.disk);
    await after.outbox.addPost(DATE, post('後'));
    await after.outbox.flush();
    expect(after.delivered.map((op) => op.kind === 'post' && op.post.text)).toEqual(['前', '後']);
    expect(after.delivered[0].attempts).toBe(2);
  });

  it('starts empty when the saved queue is unreadable', async () => {
    const { outbox, waiting } = device({ saved: '{broken' });
    await outbox.flush();
    expect(waiting()).toEqual([]);
  });
});
