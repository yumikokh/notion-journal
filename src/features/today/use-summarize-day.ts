import { useMutation } from '@tanstack/react-query';

import { isValidAIOutput } from '@/features/journal/ai-prompt';
import { outbox } from '@/features/outbox/instance';
import { loadCustomPrompt } from '@/features/settings/prompt-storage';
import { invokeAiStructure } from '@/lib/supabase';

type SummarizeArgs = {
  /** What the day holds: its posts and any other text on the page. */
  bodyText: string;
  /** That day's calendar events, pre-formatted as markdown (optional). */
  calendarContext?: string;
};

/** Summarize a day with AI and put the result in its diary field. */
export function useSummarizeDay(date: string) {
  return useMutation({
    mutationFn: async ({ bodyText, calendarContext }: SummarizeArgs) => {
      const systemPrompt = (await loadCustomPrompt()) ?? undefined;
      const result = await invokeAiStructure({ bodyText, systemPrompt, calendarContext });
      if (!isValidAIOutput(result)) throw new Error('AI returned an invalid output shape');
      await outbox.patchDay(date, { diary: result.diary.trim() });
    },
  });
}
