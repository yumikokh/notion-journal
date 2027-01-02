import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import AppTabs from './app-tabs';

jest.mock('expo-router/unstable-native-tabs', () => {
  const shell = ({ children }: { children?: unknown }) => children ?? null;
  const Trigger = Object.assign(shell.bind(null), { Icon: () => null, Label: () => null });
  return { NativeTabs: Object.assign(shell.bind(null), { Trigger }) };
});
jest.mock('@/features/storage/use-journal-home', () => ({
  useJournalFeatures: () => ({ reflectionFields: null }),
}));

let renderer: ReactTestRenderer;
const openAt = (time: Date) => {
  jest.setSystemTime(time);
  act(() => {
    renderer = TestRenderer.create(<AppTabs />);
  });
};
const todayIcon = () =>
  renderer.root
    .findAll(({ props }) => props.name === 'index')[0]
    .findAll(({ props }) => 'sf' in props)[0].props.sf;

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  act(() => renderer.unmount());
  jest.useRealTimers();
});

describe('the today tab', () => {
  it('wears the date, without a zero in front', () => {
    openAt(new Date(2026, 4, 7, 9, 0));
    expect(todayIcon()).toBe('7.calendar');
  });

  it('turns to the next day at midnight', () => {
    openAt(new Date(2026, 4, 31, 23, 59));
    expect(todayIcon()).toBe('31.calendar');
    act(() => {
      jest.advanceTimersByTime(2 * 60 * 1000);
    });
    expect(todayIcon()).toBe('1.calendar');
  });
});
