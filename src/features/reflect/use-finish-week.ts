import { useEffect } from 'react';
import { AppState } from 'react-native';

import { finishLastWeek } from './finish-week';

/** Mount once at the app root: keep the last week, even if nobody looks at it. */
export function useFinishWeek(): void {
  useEffect(() => {
    // What fails now gets another go the next time the app is opened.
    const run = () => void finishLastWeek().catch(() => {});
    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, []);
}
