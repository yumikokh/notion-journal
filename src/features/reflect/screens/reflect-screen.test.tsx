import { beforeEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import type { WeekRange } from '../week-range';
import { ReflectScreen } from './reflect-screen';

let mockWeek: string | undefined;
const mockSetParams = jest.fn((params: { week?: string }) => {
  mockWeek = params.week;
});
const mockRouter = { setParams: mockSetParams };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ week: mockWeek }),
  useRootNavigationState: () => ({ key: 'root' }),
  useRouter: () => mockRouter,
}));
jest.mock('@/hooks/use-today-key', () => ({ useTodayKey: () => '2026-06-10' }));
jest.mock('@/features/journal/use-journal-range', () => ({
  useJournalRange: () => ({ data: '2026-05-01', isLoading: false }),
}));
jest.mock('../components/week-picker', () => ({
  WeekPicker: (props: { weeks: WeekRange[]; index: number }) => mockPicker(props),
}));
jest.mock('../components/reflection-editor', () => ({ ReflectionEditor: () => null }));
const mockPicker = jest.fn((_props: { weeks: WeekRange[]; index: number }) => null);

/** The week on screen after opening with `week` in the URL. */
function open(week?: string): string {
  mockWeek = week;
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<ReflectScreen />);
  });
  act(() => renderer.update(<ReflectScreen />));
  const { weeks, index } = mockPicker.mock.lastCall![0];
  act(() => renderer.unmount());
  return weeks[index].start;
}

beforeEach(() => {
  jest.clearAllMocks();
});

it('opens on this week', () => {
  expect(open()).toBe('2026-06-08');
  expect(mockSetParams).not.toHaveBeenCalled();
});

it('opens on the week it is asked for, once', () => {
  expect(open('2026-05-11')).toBe('2026-05-11');
  expect(mockSetParams).toHaveBeenCalledTimes(1);
  expect(mockSetParams).toHaveBeenCalledWith({ week: undefined });
});

it('goes back to a week from before the first day written', () => {
  expect(open('2025-12-01')).toBe('2025-12-01');
});

it('stays on this week when the URL makes no sense', () => {
  expect(open('1')).toBe('2026-06-08');
  expect(open('2026-05-12')).toBe('2026-06-08'); // not a Monday
});
