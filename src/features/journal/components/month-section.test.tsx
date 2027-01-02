import { afterEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { buildMonthWeeks } from '@/features/journal/build-month-grid';
import type { CalendarViewMode } from '@/features/journal/calendar-prefs';
import type { MonthEntry } from '@/features/notion/types';

import { MonthSection } from './month-section';

const ENTRY: MonthEntry = {
  date: '2026-05-07',
  pageId: 'page',
  taskIds: [],
  icon: { type: 'emoji', emoji: '🌱' },
  coverUrl: null,
  feeling: '(^^)',
  feelingColor: 'pink',
  diary: '朝から散歩した。',
  habits: { Book: true, English: false, Exercise: true },
};
const MODE: CalendarViewMode = {
  label: 'きろく',
  showCover: false,
  showDiary: true,
  showMark: true,
  habits: 'all',
};

let mockEntry: MonthEntry;
jest.mock('@/features/journal/use-month-entries', () => ({
  useMonthEntries: () => ({ data: [mockEntry], isLoading: false, error: null }),
}));
jest.mock('@/features/journal/habit-icons', () => ({ habitIcon: (name: string) => name }));

let renderer: ReactTestRenderer;
const show = (entry: Partial<MonthEntry> = {}, mode: Partial<CalendarViewMode> = {}) => {
  mockEntry = { ...ENTRY, ...entry };
  act(() => {
    renderer = TestRenderer.create(
      <MonthSection
        year={2026}
        month={4}
        weeks={buildMonthWeeks(2026, 4)}
        cellWidth={53}
        cellHeight={74}
        mode={{ ...MODE, ...mode }}
        todayKey="2026-05-20"
        scheme="light"
        onDayPress={() => {}}
      />,
    );
  });
};
/** What the cell says, from top to bottom. */
const cell = () => {
  const [day] = renderer.root.findAll(
    (node) => node.props.accessibilityLabel === '5月7日' && typeof node.type === 'string',
  );
  const texts: string[] = [];
  const read = (node: (typeof day.children)[number]) => {
    if (typeof node === 'string') texts.push(node);
    else node.children.forEach(read);
  };
  read(day);
  return texts.join('');
};
const habits = () =>
  ['Book', 'English', 'Exercise'].filter(
    (name) => renderer.root.findAll((node) => (node.type as unknown) === name).length > 0,
  );

afterEach(() => {
  act(() => renderer.unmount());
});

describe('a day in the calendar', () => {
  it('opens the diary with the mood, and has the habits beside the date', () => {
    show();
    expect(cell()).toBe('7😊 朝から散歩した。');
    expect(habits()).toEqual(['Book', 'Exercise']);
  });

  it('shows the mood by itself when the diary is off', () => {
    show({}, { showDiary: false, habits: [] });
    expect(cell()).toBe('7😊');
    expect(habits()).toEqual([]);
  });

  it('leaves the mood out when it is off', () => {
    show({}, { showMark: false });
    expect(cell()).toBe('7朝から散歩した。');
  });

  it("marks a mood of the user's own by its color, and a day without one by its icon", () => {
    show({ feeling: 'とても良い' });
    expect(cell()).toBe('7● 朝から散歩した。');
    act(() => renderer.unmount());
    show({ feeling: null });
    expect(cell()).toBe('7🌱 朝から散歩した。');
  });

  it('puts nothing between the eye and the photo unless there is something to read on it', () => {
    const shades = () =>
      renderer.root.findAll(
        ({ type, props }) =>
          typeof type === 'string' &&
          JSON.stringify(props.style ?? null).includes('experimental_backgroundImage'),
      ).length;
    const cover = { coverUrl: 'https://example.com/a.jpg' };
    show(cover, { showCover: true, showDiary: false, showMark: false, habits: [] });
    expect(shades()).toBe(0);
    act(() => renderer.unmount());
    // The mode shows more, but this day has none of it.
    show({ ...cover, diary: '', habits: {} }, { showCover: true });
    expect(shades()).toBe(0);
    act(() => renderer.unmount());
    show(cover, { showCover: true });
    expect(shades()).toBe(1);
  });
});
