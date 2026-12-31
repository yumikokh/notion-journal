import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { Switch } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { TimeInline } from '@/components/time-inline';

import { loadAutoSummarySettings } from '../settings';
import { changeAutoSummary } from '../sync';

import { AutoSummaryCard } from './auto-summary-card';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});
jest.mock('@/components/time-inline', () => ({ TimeInline: () => null }));
jest.mock('@/features/outbox/instance', () => ({}));
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => null }));
const mockSchedule = jest.fn<() => Promise<boolean>>();
jest.mock('@/lib/background-run', () => ({
  scheduleBackgroundRun: () => mockSchedule(),
  cancelBackgroundRun: async () => undefined,
}));

let renderer: ReactTestRenderer;
const shown = () => JSON.stringify(renderer.toJSON());

beforeEach(async () => {
  await AsyncStorage.clear();
  mockSchedule.mockReset().mockResolvedValue(true);
  await act(async () => {
    renderer = TestRenderer.create(<AutoSummaryCard />);
  });
});

// Stops the timer for the next summary.
afterEach(() => changeAutoSummary({ enabled: false }));

const turnOn = () => act(async () => renderer.root.findByType(Switch).props.onValueChange(true));

it('is off at first and only shows the time once it is on', async () => {
  expect(shown()).not.toMatch('まとめる時刻');
  await turnOn();
  expect(shown()).toMatch('まとめる時刻');
  expect(shown()).toMatch('その日');
  expect(await loadAutoSummarySettings()).toMatchObject({ enabled: true, time: '23:00' });
});

it('says that a morning time is about the day before', async () => {
  await turnOn();
  await act(async () => renderer.root.findByType(TimeInline).props.onChange('06:00'));
  expect(shown()).toMatch('前の日');
  expect(await loadAutoSummarySettings()).toMatchObject({ time: '06:00' });
});

it('says so when it can only run while the app is open', async () => {
  mockSchedule.mockResolvedValue(false);
  await turnOn();
  expect(shown()).toMatch('アプリのバックグラウンド更新');
});
