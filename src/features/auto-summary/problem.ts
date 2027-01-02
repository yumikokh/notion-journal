import { StoredValue } from '@/lib/stored-value';

/**
 * What the user has to fix before days are summarized again, in words for the
 * screen; null when there is nothing. Runs happen out of sight, so without it
 * a used-up balance would just look like the summaries had stopped.
 */
export const summaryProblem = new StoredValue<string | null>(
  'nikki.auto_summary_problem',
  (raw) => raw,
);
