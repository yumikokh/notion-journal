import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { useAiAvailability } from '@/features/ai/generate';
import { aiProvider } from '@/features/ai/provider';
import { resetWritingStyleCache, saveWritingStyle } from '@/features/ai/writing-style';
import type { AiAvailability } from '@/lib/on-device-ai';

import { AiSection } from './ai-section';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-secure-store', () => ({}));
jest.mock('@/features/ai/generate', () => ({ useAiAvailability: jest.fn() }));
jest.mock('@/features/ai/components/ai-choice-card', () => ({ AiChoiceCard: () => 'どのAIを使うか' }));
jest.mock('@/features/auto-summary/components/auto-summary-card', () => ({
  AutoSummaryCard: () => '毎日自動でまとめる',
}));
jest.mock('@/features/storage/use-journal-home', () => ({
  useJournalFeatures: () => ({ diary: true }),
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  aiProvider.reset();
  resetWritingStyleCache();
});

async function show(availability: AiAvailability): Promise<ReactTestRenderer> {
  jest.mocked(useAiAvailability).mockReturnValue(availability);
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(<AiSection />);
  });
  return renderer;
}

it('leads to how the AI writes once there is one, and says what is chosen', async () => {
  await saveWritingStyle({ tone: 'polite', length: 'short', rules: [] });
  const renderer = await show('available');
  const text = JSON.stringify(renderer.toJSON());
  expect(text).toMatch('どのAIを使うか');
  expect(text).toMatch('です・ます・短め');
  expect(text).toMatch('毎日自動でまとめる');

  const row = renderer.root.find(
    (node) => node.props.accessibilityLabel === '文章の書き方' && !!node.props.onPress,
  );
  act(() => row.props.onPress());
  expect(mockPush).toHaveBeenCalledWith('/writing-style');
});

it.each(['notEnabled', 'notReady', 'unsupported'] as const)(
  'only offers the choice while there is none (%s)',
  async (availability) => {
    const text = JSON.stringify((await show(availability)).toJSON());
    expect(text).toMatch('どのAIを使うか');
    expect(text).not.toMatch('文章の書き方');
    expect(text).not.toMatch('毎日自動でまとめる');
  },
);
