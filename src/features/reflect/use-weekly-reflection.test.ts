import { describe, expect, it, jest } from '@jest/globals';

import type { Operation } from '@/features/outbox/outbox';

import { mergePendingReflection } from './use-weekly-reflection';
import { emptyWeeklyReflection } from './weekly-reflection';

jest.mock('expo-secure-store', () => ({}));
jest.mock('@/features/outbox/instance', () => ({}));

const MONDAY = '2026-06-08';
const SUNDAY = '2026-06-14';
const saved = emptyWeeklyReflection(MONDAY, SUNDAY);

describe('mergePendingReflection', () => {
  const save = (id: string, summary: string, weekStart = MONDAY): Operation => ({
    id,
    createdAt: '',
    attempts: 0,
    error: null,
    rejected: false,
    kind: 'reflection',
    weekStart,
    weekEnd: SUNDAY,
    fields: {},
    summary,
  });

  it('shows a page that is still on its way', () => {
    const { reflection, pending } = mergePendingReflection({ ...saved, good: '歩いた' }, [
      save('1', '別の週', '2026-06-15'),
      save('2', '静かな週。'),
    ]);
    expect(reflection).toMatchObject({ good: '歩いた', bodyMarkdown: '静かな週。' });
    expect(pending?.id).toBe('2');
  });

  it('has nothing pending otherwise', () => {
    expect(mergePendingReflection(saved, [])).toEqual({ reflection: saved, pending: null });
  });
});
