import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { addDays, toDateKey } from '@/lib/date';

/**
 * Today's date key, kept current while the app stays open past midnight or
 * comes back from the background the next morning — otherwise the first
 * post of the day would land on yesterday's page.
 */
export function useTodayKey(): string {
  const [todayKey, setTodayKey] = useState(() => toDateKey(new Date()));

  useEffect(() => {
    const update = () => setTodayKey(toDateKey(new Date()));
    const tomorrow = addDays(new Date(), 1);
    tomorrow.setHours(0, 0, 0, 0);
    const timer = setTimeout(update, tomorrow.getTime() - Date.now() + 500);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [todayKey]);

  return todayKey;
}
