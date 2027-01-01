import { useMutation } from '@tanstack/react-query';

import { loadStyleForAi } from '@/features/ai/generate';
import { summarizeDay } from '@/features/journal/summarize-day';
import { outbox } from '@/features/outbox/instance';
import { loadCustomPrompt } from '@/features/settings/prompt-storage';

type SummarizeArgs = {
  /** What the day holds: its posts and any other text on the page. */
  bodyText: string;
  /** That day's calendar events, pre-formatted as markdown (optional). */
  calendarContext?: string;
};

/** Summarize a day with AI and put the result in its diary field. */
export function useSummarizeDay(date: string) {
  return useMutation({
    // The phone's own AI needs no network, and Claude should say so right away.
    networkMode: 'always',
    mutationFn: async ({ bodyText, calendarContext }: SummarizeArgs) => {
      const diary = await summarizeDay(bodyText, {
        calendarContext,
        style: await loadStyleForAi(),
        instructions: await loadCustomPrompt(),
      });
      await outbox.patchDay(date, { diary });
    },
  });
}
