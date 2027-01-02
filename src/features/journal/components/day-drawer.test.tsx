import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { FlatList, ScrollView } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { ThemedView } from '@/components/themed-view';

import { DayDrawer } from './day-drawer';
import { DayPage } from './day-page';

jest.mock('./day-page', () => ({ DayPage: jest.fn(() => null) }));

const WIDTH = 390;
const onClose = jest.fn();
let renderer: ReactTestRenderer;

const pages = () => renderer.root.findAllByType(DayPage).map(({ props }) => props);
const list = () => renderer.root.findByType(FlatList).props;
const activeDays = () =>
  pages()
    .filter(({ active }) => active)
    .map(({ date }) => date);

const layout = { nativeEvent: { layout: { width: WIDTH, height: 800, x: 0, y: 0 } } };
/** Lays out the pager, and the list inside it. */
const layOut = () => {
  const pager = renderer.root.find(
    ({ type, props }) => type === ThemedView && typeof props.onLayout === 'function',
  );
  act(() => pager.props.onLayout(layout));
};

/** Swipes `days` to the later days, or back when negative. */
const swipe = (days: number) => {
  const { data } = list();
  const scroller = renderer.root.findByType(ScrollView).props;
  const width = data.length * WIDTH;
  const index = data.indexOf(activeDays()[0]) + days;
  const nativeEvent = {
    contentOffset: { x: index * WIDTH, y: 0 },
    contentSize: { width, height: 800 },
    layoutMeasurement: { width: WIDTH, height: 800 },
  };
  act(() => {
    scroller.onLayout(layout);
    scroller.onContentSizeChange(width, 800);
    scroller.onScroll({ nativeEvent, timeStamp: 1 });
    scroller.onMomentumScrollEnd({ nativeEvent });
  });
  act(() => jest.runAllTimers());
};

const open = (date: string) => <DayDrawer date={date} onClose={onClose} />;

beforeEach(() => {
  jest.useFakeTimers();
  act(() => {
    renderer = TestRenderer.create(open('2027-01-01'));
  });
  layOut();
});

afterEach(() => {
  act(() => renderer.unmount());
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe('the days in the drawer', () => {
  it('opens on the day that was tapped', () => {
    expect(activeDays()).toEqual(['2027-01-01']);
    expect(list().initialScrollIndex).toBe(list().data.indexOf('2027-01-01'));
  });

  it('turns to the day before and after, across months and years', () => {
    swipe(-1);
    expect(activeDays()).toEqual(['2026-12-31']);
    swipe(2);
    expect(activeDays()).toEqual(['2027-01-02']);
  });

  it('only lets one day read its page at a time', () => {
    swipe(1);
    expect(pages().length).toBeGreaterThan(1);
    expect(activeDays()).toHaveLength(1);
  });

  it('stays on a day while something unsent is being written there', () => {
    expect(list().scrollEnabled).toBe(true);
    act(() => pages()[0].onDraftChange(true));
    expect(list().scrollEnabled).toBe(false);
    act(() => pages()[0].onDraftChange(false));
    expect(list().scrollEnabled).toBe(true);
  });

  it('goes to another day when a link opens one', () => {
    swipe(1);
    act(() => renderer.update(open('2026-11-25')));
    layOut();
    expect(activeDays()).toEqual(['2026-11-25']);
  });
});
