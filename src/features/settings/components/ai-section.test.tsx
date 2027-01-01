import { expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { useAiAvailability } from '@/features/ai/generate';
import type { AiAvailability } from '@/lib/on-device-ai';

import { AiSection } from './ai-section';

jest.mock('@/features/ai/generate', () => ({ useAiAvailability: jest.fn() }));
jest.mock('@/features/ai/components/ai-choice-card', () => ({ AiChoiceCard: () => 'どのAIを使うか' }));
jest.mock('@/features/ai/components/writing-style-card', () => ({ WritingStyleCard: () => '文体' }));
jest.mock('@/features/auto-summary/components/auto-summary-card', () => ({
  AutoSummaryCard: () => null,
}));

/** What the section renders, as text to search in. */
async function show(availability: AiAvailability): Promise<string> {
  jest.mocked(useAiAvailability).mockReturnValue(availability);
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(<AiSection />);
  });
  return JSON.stringify(renderer.toJSON());
}

it('lets the user change the instructions once there is an AI to follow them', async () => {
  const shown = await show('available');
  expect(shown).toMatch('どのAIを使うか');
  expect(shown).toMatch('文体');
  expect(shown).toMatch('AIへの指示');
});

it.each(['notEnabled', 'notReady', 'unsupported'] as const)(
  'only offers the choice while there is none (%s)',
  async (availability) => {
    const shown = await show(availability);
    expect(shown).toMatch('どのAIを使うか');
    expect(shown).not.toMatch('文体');
    expect(shown).not.toMatch('AIへの指示');
  },
);
