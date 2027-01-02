import { beforeEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { DiaryCard } from '@/features/journal/components/diary-card';

import { Composer } from './composer';

const mockPatchDay = jest.fn();
jest.mock('@/features/outbox/instance', () => ({
  outbox: { patchDay: (...args: unknown[]) => mockPatchDay(...args) },
}));
jest.mock('@/features/journal/use-feeling-colors', () => ({
  useFeelingColors: () => () => ({ background: '#fff', text: '#000' }),
}));

function render(ui: React.ReactElement): ReactTestRenderer {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(ui);
  });
  return renderer;
}

/** The outermost element with this label and a handler, i.e. ours. */
function find(renderer: ReactTestRenderer, label: string) {
  return renderer.root.findAll((node) => node.props.accessibilityLabel === label)[0];
}
const press = (renderer: ReactTestRenderer, label: string) =>
  act(() => find(renderer, label).props.onPress());
const type = (renderer: ReactTestRenderer, label: string, text: string) =>
  act(() => find(renderer, label).props.onChangeText(text));

beforeEach(() => {
  mockPatchDay.mockClear();
  jest.useFakeTimers();
});

it('tells while something unsent is in it', () => {
  const onDraftChange = jest.fn();
  const renderer = render(
    <Composer showFeelings onSubmit={jest.fn()} onDraftChange={onDraftChange} />,
  );
  expect(onDraftChange).not.toHaveBeenCalled();
  type(renderer, '投稿の本文', '散歩');
  expect(onDraftChange).toHaveBeenLastCalledWith(true);
  type(renderer, '投稿の本文', '');
  expect(onDraftChange).toHaveBeenLastCalledWith(false);
  type(renderer, '投稿の本文', '散歩');
  // Sending may take the composer away with it.
  act(() => renderer.unmount());
  expect(onDraftChange).toHaveBeenLastCalledWith(false);
});

it('posts a mood with words, then starts over', () => {
  const onSubmit = jest.fn();
  const renderer = render(<Composer showFeelings onSubmit={onSubmit} />);
  expect(find(renderer, '投稿する').props.disabled).toBe(true);
  press(renderer, '気分 うれしい');
  type(renderer, '投稿の本文', ' いい天気\n');
  press(renderer, '投稿する');
  expect(onSubmit).toHaveBeenCalledWith({ feeling: '(^^)', text: 'いい天気' });
  expect(find(renderer, '投稿の本文').props.value).toBe('');
  expect(find(renderer, '投稿する').props.disabled).toBe(true);
});

it('posts a mood alone, and has no moods without a column for them', () => {
  const onSubmit = jest.fn();
  const renderer = render(<Composer showFeelings onSubmit={onSubmit} />);
  press(renderer, '気分 かなしい');
  press(renderer, '投稿する');
  expect(onSubmit).toHaveBeenCalledWith({ feeling: '(TT)', text: '' });
  expect(find(render(<Composer showFeelings={false} onSubmit={onSubmit} />), '気分 うれしい')).toBeUndefined();
});

it('saves the diary by itself after a pause in typing', () => {
  const renderer = render(<DiaryCard date="2026-06-10" value="" />);
  type(renderer, 'DIARY', 'よ');
  type(renderer, 'DIARY', 'よい日');
  expect(mockPatchDay).not.toHaveBeenCalled();
  act(() => jest.runAllTimers());
  expect(mockPatchDay.mock.calls).toEqual([['2026-06-10', { diary: 'よい日' }]]);
});

it('saves the diary when the screen closes mid-sentence', () => {
  const renderer = render(<DiaryCard date="2026-06-10" value="" />);
  type(renderer, 'DIARY', 'とちゅう');
  act(() => renderer.unmount());
  expect(mockPatchDay.mock.calls).toEqual([['2026-06-10', { diary: 'とちゅう' }]]);
  act(() => jest.runAllTimers());
  expect(mockPatchDay).toHaveBeenCalledTimes(1);
});
