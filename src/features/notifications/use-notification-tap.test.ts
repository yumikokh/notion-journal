import { expect, it, jest } from '@jest/globals';

import { reminderHref } from './use-notification-tap';

jest.mock('expo-router', () => ({}));
jest.mock('expo-notifications', () => ({}));

it('opens the screen a reminder is about', () => {
  const today = '2026-06-10';
  expect(reminderHref({ reminderKind: 'daily', dateKey: today }, today)).toBe('/');
  expect(reminderHref({ reminderKind: 'weekly', dateKey: today }, today)).toBe('/reflect');
  // Tapped the next morning: yesterday is on the calendar, not under 今日.
  expect(reminderHref({ reminderKind: 'daily', dateKey: '2026-06-09' }, today)).toEqual({
    pathname: '/calendar',
    params: { date: '2026-06-09' },
  });
});
