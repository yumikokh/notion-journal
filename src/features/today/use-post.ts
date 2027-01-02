import { useCallback } from 'react';

import type { Feeling } from '@/features/journal/feelings';
import { outbox } from '@/features/outbox/instance';
import { toDateKey } from '@/lib/date';

import { LATE_POST_LABEL, formatTimeLabel } from './post';

/**
 * Write a post to a day. Its mood also becomes the day's mood, so the latest
 * one wins. Never waits for Notion: the outbox delivers it in the background.
 */
export function usePost(date: string) {
  return useCallback(
    ({ feeling, text }: { feeling: Feeling | null; text: string }) => {
      const now = new Date();
      const time = date === toDateKey(now) ? formatTimeLabel(now) : LATE_POST_LABEL;
      void outbox.addPost(date, { time, feeling, text });
      if (feeling) void outbox.patchDay(date, { feeling });
    },
    [date],
  );
}
