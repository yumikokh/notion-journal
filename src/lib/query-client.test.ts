import { describe, expect, it } from '@jest/globals';
import { QueryClient, QueryObserver, type Query, type QueryKey } from '@tanstack/react-query';

import { retryFailedQueries, shouldPersistQuery } from './query-client';

function fakeQuery(queryKey: QueryKey, status: 'success' | 'error' = 'success'): Query {
  return { queryKey, state: { status } } as Query;
}

describe('shouldPersistQuery', () => {
  it('keeps what the user reads, so a cold start shows it at once', () => {
    expect(shouldPersistQuery(fakeQuery(['journal', 'day', '2026-05-25']))).toBe(true);
    expect(shouldPersistQuery(fakeQuery(['journal', 'month', '2026-05']))).toBe(true);
    expect(shouldPersistQuery(fakeQuery(['reflection', 'week', '2026-05-18']))).toBe(true);
  });

  it('skips failed queries', () => {
    expect(shouldPersistQuery(fakeQuery(['journal', 'day', '2026-05-25'], 'error'))).toBe(false);
  });

  it('skips unknown roots by default so new queries opt in explicitly', () => {
    expect(shouldPersistQuery(fakeQuery(['notion', 'data-sources']))).toBe(false);
  });
});

describe('retryFailedQueries', () => {
  it('reads again only what failed and is on screen', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let online = false;
    const calls: string[] = [];
    const read = (name: string) => () => {
      calls.push(name);
      return online ? Promise.resolve(name) : Promise.reject(new Error('offline'));
    };
    client.setQueryData(['fine'], 'cached');
    const watch = (name: string) =>
      new QueryObserver(client, {
        queryKey: [name],
        queryFn: read(name),
        staleTime: Infinity,
      }).subscribe(() => {});
    const stop = [watch('fine'), watch('failed')];
    await client.fetchQuery({ queryKey: ['left'], queryFn: read('left') }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 0));

    online = true;
    calls.length = 0;
    await retryFailedQueries(client);
    expect(calls).toEqual(['failed']);
    expect(client.getQueryData(['failed'])).toBe('failed');

    stop.forEach((unsubscribe) => unsubscribe());
    client.clear();
  });
});
