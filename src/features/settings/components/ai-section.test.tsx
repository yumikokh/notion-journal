import { expect, it, jest } from '@jest/globals';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { useAiAvailability, type AiAvailability } from '@/lib/on-device-ai';

import { AiSection } from './ai-section';

jest.mock('@/lib/on-device-ai', () => ({ useAiAvailability: jest.fn() }));

/** What the section renders, as text to search in. */
async function show(availability: AiAvailability): Promise<string> {
  jest.mocked(useAiAvailability).mockReturnValue(availability);
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(<AiSection />);
  });
  return JSON.stringify(renderer.toJSON());
}

it('lets the user change the instructions where the AI works', async () => {
  expect(await show('available')).toMatch('保存');
});

it('says how to get the AI where it could work', async () => {
  const notEnabled = await show('notEnabled');
  expect(notEnabled).toMatch('Apple Intelligence');
  expect(notEnabled).not.toMatch('保存');
  expect(await show('notReady')).toMatch('準備をしています');
});

it('says nothing on a phone that will never have it', async () => {
  expect(await show('unsupported')).toBe('null');
});
