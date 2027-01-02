import { useEffect } from 'react';
import { AppState } from 'react-native';

import { syncAutoSummary } from './sync';

/** Mount once at the app root: make up for what didn't happen in the background. */
export function useAutoSummary(): void {
  useEffect(() => {
    // Best-effort: the day's own button is still there when this fails.
    const run = () => void syncAutoSummary().catch(() => {});
    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, []);
}
