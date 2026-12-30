import { describe, expect, it } from '@jest/globals';
import type { Query, QueryKey } from '@tanstack/react-query';

import { shouldPersistQuery } from './query-client';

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
