import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { NotionNetworkError } from '@/features/notion/client';
import type { JournalStore, JournalText } from '@/features/storage/journal-store';

import { SearchResults } from './search-results';

type Refresh = JournalStore['refreshTexts'];
const mockStore = {
  readTexts: jest.fn<() => Promise<JournalText[]>>(),
  refreshTexts: jest.fn<Refresh>(),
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

let queryClient: QueryClient;
let renderer: ReactTestRenderer;
beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockStore.readTexts.mockResolvedValue([]);
  mockStore.refreshTexts.mockResolvedValue(undefined);
  queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } },
  });
});

afterEach(() => {
  act(() => renderer.unmount());
  queryClient.clear();
});

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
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
    mockStore.readTexts.mockResolvedValue([day('2024-11-25', '京都へ行った'), day('2025-01-01', '大阪')]);
    await show('京都');
    expect(shown()).toContain('1件');
    expect(shown()).toContain('2024年11月25日 (月)');
    expect(shown()).toContain('京都へ行った');
    expect(shown()).not.toContain('大阪');
    press('2024年11月25日 (月)');
    expect(mockDrawer).toHaveBeenLastCalledWith('2024-11-25');
  });

  it('goes to the week of a reflection', async () => {
    mockStore.readTexts.mockResolvedValue([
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
    mockStore.readTexts.mockResolvedValue([day('2024-11-25', '京都')]);
    await show('名古屋 ');
    expect(shown()).toContain('「名古屋」は見つかりませんでした');
  });

  it('reads nothing before the search is opened', async () => {
    mockFocused = false;
    await show('');
    expect(mockStore.readTexts).not.toHaveBeenCalled();
    expect(mockStore.refreshTexts).not.toHaveBeenCalled();
  });

  it('searches what has arrived while the rest is still being read', async () => {
    let finish = () => {};
    mockStore.refreshTexts.mockImplementation(async (onProgress) => {
      mockStore.readTexts.mockResolvedValue([day('2026-06-10', '京都')]);
      onProgress({ done: 120, total: 400 });
      await new Promise<void>((resolve) => (finish = resolve));
    });
    await show('京都');
    expect(shown()).toContain('120 / 400');
    expect(shown()).toContain('1件');

    mockStore.readTexts.mockResolvedValue([day('2026-06-10', '京都'), day('2020-06-10', '京都')]);
    finish();
    await settle();
    expect(shown()).not.toContain('/ 400');
    expect(shown()).toContain('2件');
  });

  it('goes on with what it has when Notion is out of reach, and can try again', async () => {
    mockStore.readTexts.mockResolvedValue([day('2026-06-10', '京都')]);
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
