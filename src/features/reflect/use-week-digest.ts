import { useMutation, useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import { useAiProvider } from '@/features/ai/provider';
import { useWritingStyle } from '@/features/ai/writing-style';
import { queryKeys } from '@/lib/query-keys';

import { loadDigest } from './digest-store';
import { isSamePage, plainLead, withHardDays } from './digest-text';
import { finishWeek } from './finish-week';
import { digestSource, makeDigest } from './make-digest';
import { canDigest, isWorthDigesting, type WeekDigest } from './week-digest';
import type { WeekFacts } from './week-facts';
import type { WeekItem } from './week-items';
import { relativeWeekLabel, type WeekRange } from './week-range';
import type { WeeklyReflection } from './weekly-reflection';

export type ShownDigest = {
  lead: string;
  digest: WeekDigest | null;
  /** The page holds something other than what was put there from here. */
  hasOwnPage: boolean;
  isAsking: boolean;
  /** Why the AI gave nothing, as an error, or "useless" when asking again is no use. */
  problem: Error | 'useless' | null;
  /** Set when the user may ask for it. */
  ask: (() => void) | null;
};

type Input = {
  range: WeekRange;
  today: Date;
  /** Whether this page is the one on screen. */
  active: boolean;
  week: { items: WeekItem[]; facts: WeekFacts; isSettled: boolean };
  /** Undefined while it isn't known. */
  reflection: WeeklyReflection | undefined;
};

/**
 * What to say about a week. This week and the last are put together by
 * themselves; for the ones before the user has to ask, or paging through
 * them would send (and cost) something every time.
 */
export function useWeekDigest({ range, today, active, week, reflection }: Input): ShownDigest {
  const { items, facts, isSettled } = week;
  const provider = useAiProvider();
  const style = useWritingStyle();
  const isFocused = useIsFocused();
  const stored = useQuery({
    queryKey: queryKeys.weekDigest(range.start),
    queryFn: () => loadDigest(range.start),
    staleTime: Infinity,
  }).data;

  const { mutate, isPending, error } = useMutation({
    // Without a connection, it should say so right away.
    networkMode: 'always',
    mutationFn: () => makeDigest(range.start, items),
    // It waits for its turn when it can't be kept now.
    onSuccess: () => void finishWeek(range).catch(() => {}),
  });

  const body = reflection?.bodyMarkdown.trim() ?? '';
  const isOurs = Boolean(stored?.page) && isSamePage(body, stored?.page ?? '');
  const hasOwnPage = body !== '' && !isOurs;

  const source = digestSource(items);
  const canAsk =
    stored !== undefined &&
    reflection !== undefined &&
    body === '' &&
    provider !== undefined &&
    canDigest(provider) &&
    isWorthDigesting(items);
  const isNew = canAsk && stored.source !== source;
  const isRecent = relativeWeekLabel(range, today) !== null;
  const shouldAsk = isNew && isRecent && isSettled && active && isFocused;
  const madeFrom = stored?.source;
  useEffect(() => {
    if (shouldAsk) mutate();
    // Also when one was made meanwhile from what there was before. After an
    // error none of these change, so it isn't asked over and over.
  }, [shouldAsk, source, madeFrom, mutate]);

  const digest = hasOwnPage ? null : (stored?.digest ?? null);
  return {
    lead: digest ? withHardDays(digest.lead, items, style?.tone ?? null) : plainLead(facts),
    digest,
    hasOwnPage,
    isAsking: isPending,
    problem: isNew ? error : canAsk && !digest ? 'useless' : null,
    ask: isNew && isSettled && !isPending && (!isRecent || error) ? () => mutate() : null,
  };
}
