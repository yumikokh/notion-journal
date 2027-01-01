import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FlatList } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { NotionNetworkError } from '@/features/notion/client';
import type { JournalStore, JournalText, JournalTexts } from '@/features/storage/journal-store';

import { SearchResults } from './search-results';

const mockStore = {
  readTexts: jest.fn<JournalStore['readTexts']>(),
  refreshTexts: jest.fn<JournalStore['refreshTexts']>(),
  findTexts: jest.fn<JournalStore['findTexts']>(),
};
jest.mock('@/features/storage/current-store', () => ({ currentStore: async () => mockStore }));
jest.mock('@/features/storage/use-journal-home', () => ({ useJournalHome: () => 'notion' }));
jest.mock('@/features/outbox/instance', () => ({ useOutbox: () => mockOutbox }));
const mockOutbox = { operations: [], needsReconnect: false };
jest.mock('@/features/journal/use-feeling-colors', () => ({
  useFeelingColors: () => () => ({ background: '#fff', text: '#000' }),
}));
jest.mock('@/features/journal/components/day-drawer', () => ({
  DayDrawer: (props: { date: string | null }) => mockDrawer(props.date),
}));
const mockDrawer = jest.fn((_date: string | null) => null);
const mockNavigate = jest.fn();
let mockFocused = true;
jest.mock('expo-router', () => ({
  useIsFocused: () => mockFocused,
  useRouter: () => ({ navigate: mockNavigate }),
}));

const day = (date: string, text: string): JournalText => ({ kind: 'day', date, feeling: null, text });
/** What the device knows. */
const knows = (texts: JournalText[], more: Partial<JournalTexts> = {}) =>
  mockStore.readTexts.mockResolvedValue({ texts, complete: true, unreadUpTo: null, ...more });
const PARTLY = { complete: false, unreadUpTo: '2026-10-02' };

let queryClient: QueryClient;
let renderer: ReactTestRenderer;
beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  knows([]);
  mockStore.refreshTexts.mockResolvedValue(undefined);
  mockStore.findTexts.mockResolvedValue(null);
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity, retryDelay: 0 },
      mutations: { gcTime: Infinity },
    },
  });
});

afterEach(() => {
  act(() => renderer.unmount());
  queryClient.clear();
});

const settle = (ms = 30) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
/** A pause in typing, and what follows from it. */
async function pause(): Promise<void> {
  await settle(600);
  await settle();
}
const view = (query: string) => (
  <QueryClientProvider client={queryClient}>
    <SearchResults query={query} />
  </QueryClientProvider>
);
async function show(query: string): Promise<void> {
  act(() => {
    renderer = TestRenderer.create(view(query));
  });
  await settle();
}
/** All text on the screen, run together. */
function shown(): string {
  const collect = (node: unknown): string =>
    typeof node === 'string'
      ? node
      : Array.isArray(node)
        ? node.map(collect).join('')
        : node && typeof node === 'object' && 'children' in node
          ? collect(node.children)
          : '';
  return collect(renderer.toJSON());
}
const press = (text: string) => {
  const row = renderer.root
    .findAll((node) => typeof node.props.onPress === 'function')
    .findLast((node) => node.findAll((child) => child.props.children === text).length > 0);
  act(() => row?.props.onPress());
};

describe('search results', () => {
  it('lists the days that have the words, and opens one', async () => {
    knows([day('2024-11-25', '京都へ行った'), day('2025-01-01', '大阪')]);
    await show('京都');
    expect(shown()).toContain('1件');
    expect(shown()).toContain('2024年11月25日 (月)');
    expect(shown()).toContain('京都へ行った');
    expect(shown()).not.toContain('大阪');
    press('2024年11月25日 (月)');
    expect(mockDrawer).toHaveBeenLastCalledWith('2024-11-25');
  });

  it('goes to the week of a reflection', async () => {
    knows([
      { kind: 'week', date: '2026-05-04', feeling: null, text: '京都' },
    ]);
    await show('京都');
    press('2026年 5/4 - 5/10 のふりかえり');
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: '/reflect',
      params: { week: '2026-05-04' },
    });
  });

  it('says so when nothing was found', async () => {
    knows([day('2024-11-25', '京都')]);
    await show('名古屋 ');
    expect(shown()).toContain('「名古屋」は見つかりませんでした');
  });

  it('reads nothing before the search is opened', async () => {
    mockFocused = false;
    await show('');
    expect(mockStore.readTexts).not.toHaveBeenCalled();
    expect(mockStore.refreshTexts).not.toHaveBeenCalled();
  });

  it('asks Notion for nothing when everything is here', async () => {
    knows([day('2026-06-10', '京都')]);
    await show('京都');
    await pause();
    expect(mockStore.findTexts).not.toHaveBeenCalled();
    expect(shown()).not.toContain('もっと前も読み込む');
  });

  it('has Notion look through the rest once typing pauses', async () => {
    knows([day('2026-12-10', '京都')], PARTLY);
    mockStore.findTexts.mockImplementation(async () => {
      knows([day('2026-12-10', '京都'), day('2021-04-01', '京都の桜')], PARTLY);
      return ['100'];
    });
    await show('');
    act(() => renderer.update(view('京')));
    act(() => renderer.update(view('京都 ')));
    await settle();
    expect(shown()).toContain('1件');
    expect(mockStore.findTexts).not.toHaveBeenCalled();

    await pause();
    expect(mockStore.findTexts.mock.calls).toEqual([[['京都'], null]]);
    expect(shown()).toContain('2件以上');

    mockStore.findTexts.mockResolvedValue(null);
    act(() => renderer.root.findByType(FlatList).props.onEndReached());
    await settle();
    expect(mockStore.findTexts).toHaveBeenLastCalledWith(['京都'], ['100']);
    expect(shown()).not.toContain('以上');
  });

  it('does not say that there is nothing before Notion has answered', async () => {
    let answer = () => {};
    knows([day('2026-12-10', '大阪')], PARTLY);
    mockStore.findTexts.mockImplementation(
      () => new Promise((resolve) => (answer = () => resolve(null))),
    );
    await show('京都');
    await pause();
    expect(shown()).not.toContain('見つかりませんでした');
    answer();
    await settle();
    expect(shown()).toContain('「京都」は見つかりませんでした');
  });

  it('tells how far back the posts are searched, and reads on when asked to', async () => {
    knows([day('2026-12-10', '京都')], PARTLY);
    await show('京都');
    expect(shown()).toContain('2026年10月2日以前の本文は、まだ探していません');

    let finish = () => {};
    mockStore.refreshTexts.mockImplementation(async ({ onProgress }) => {
      knows([day('2026-12-10', '京都'), day('2026-08-10', '京都')], {
        ...PARTLY,
        unreadUpTo: '2026-06-24',
      });
      onProgress?.({ done: 45, total: 100 });
      await new Promise<void>((resolve) => (finish = resolve));
    });
    act(() => renderer.root.findByProps({ label: 'もっと前も読み込む' }).props.onPress());
    await settle();
    expect(shown()).toContain('45 / 100');
    expect(shown()).toContain('2件');

    finish();
    await settle();
    expect(shown()).toContain('2026年6月24日以前');
    expect(shown()).toContain('もっと前も読み込む');
  });

  it('goes on with what it has when Notion is out of reach, and can try again', async () => {
    knows([day('2026-06-10', '京都')]);
    mockStore.refreshTexts.mockRejectedValue(new NotionNetworkError('query', new Error('offline')));
    await show('京都');
    expect(shown()).toContain('前に読み込んだ分から探しています');
    expect(shown()).toContain('1件');

    mockStore.refreshTexts.mockResolvedValue(undefined);
    act(() => renderer.root.findByProps({ label: 'もう一度読み込む' }).props.onPress());
    await settle();
    expect(shown()).not.toContain('前に読み込んだ分');
  });
});
