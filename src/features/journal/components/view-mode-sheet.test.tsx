import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert, TextInput } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { DEFAULT_PREFS, type CalendarPrefs } from '@/features/journal/calendar-prefs';

import { ViewModeSheet } from './view-mode-sheet';

const HABITS = [
  { key: 'Book', name: 'Book' },
  { key: 'English', name: 'English' },
];

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let prefs: CalendarPrefs;
let renderer: ReactTestRenderer;

const sheet = () => (
  <ViewModeSheet
    visible
    onClose={() => {}}
    prefs={prefs}
    onChange={(mutate) => {
      prefs = mutate(prefs);
      renderer.update(sheet());
    }}
    habits={HABITS}
    scheme="light"
  />
);

beforeEach(() => {
  prefs = DEFAULT_PREFS;
  act(() => {
    renderer = TestRenderer.create(sheet());
  });
});
afterEach(() => {
  act(() => renderer.unmount());
});

const named = (label: string) =>
  renderer.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  )[0];
const press = (label: string) => act(() => named(label).props.onPress());
const nameField = () => renderer.root.findByType(TextInput);

describe('the sheet for what the calendar shows', () => {
  it('switches modes and changes what the picked one is made of', () => {
    press('きろく');
    expect(prefs.activeMode).toBe(1);
    expect(nameField().props.value).toBe('きろく');
    press('写真をカレンダーに表示');
    press('日記をカレンダーに表示');
    expect(prefs.modes[1]).toMatchObject({ showCover: true, showDiary: false, showMark: true });
    expect(prefs.modes[0]).toEqual(DEFAULT_PREFS.modes[0]);
  });

  it('offers single habits only while habits are shown', () => {
    expect(named('Bookをカレンダーに表示')).toBeUndefined();
    press('習慣をカレンダーに表示');
    expect(prefs.modes[0].habits).toBe('all');
    press('Bookをカレンダーに表示');
    expect(prefs.modes[0].habits).toEqual(['English']);
    press('Englishをカレンダーに表示');
    expect(named('Bookをカレンダーに表示')).toBeUndefined();
  });

  it('adds a mode, which never stays without a name', () => {
    press('表示モードを追加');
    expect(prefs.activeMode).toBe(3);
    act(() => nameField().props.onChangeText(''));
    act(() => nameField().props.onEndEditing());
    expect(prefs.modes[3].label).toBe('モード4');
  });

  it('asks before it deletes one', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    press('「写真」を削除');
    expect(prefs.modes).toHaveLength(3);
    const [, , buttons] = alert.mock.calls[0];
    act(() => buttons?.find(({ style }) => style === 'destructive')?.onPress?.());
    expect(prefs.modes.map(({ label }) => label)).toEqual(['きろく', '習慣']);
    alert.mockRestore();
  });
});
