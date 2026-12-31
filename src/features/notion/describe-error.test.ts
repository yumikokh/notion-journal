import { expect, it, jest } from '@jest/globals';

import { OnDeviceAiError } from '@/lib/on-device-ai';

import { NotionApiError, NotionNetworkError } from './client';
import { describeError } from './describe-error';
import { NotionNotReadyError } from './session';

jest.mock('expo-secure-store', () => ({}));

it('says what to do in the words of the app, not of the API', () => {
  const api = (status: number) => describeError(new NotionApiError('op', status, 'code', 'Diary gone'));
  expect(describeError(new NotionNetworkError('op', 'timeout'))).toMatch('電波');
  expect(api(401)).toMatch('トークン');
  expect(api(404)).toMatch('「接続」');
  expect(api(429)).toMatch('混み合って');
  expect(api(503)).toMatch('混み合って');
  expect(describeError(new NotionNotReadyError('connection'))).toMatch('つながっていません');
  expect(describeError(new NotionNotReadyError('reflection'))).toMatch('選ばれていません');
});

it('keeps the detail when only that explains the problem', () => {
  expect(describeError(new NotionApiError('op', 400, 'validation_error', 'Diary gone'))).toMatch('Diary gone');
  expect(describeError(new Error('boom'))).toMatch('boom');
});

it('explains the AI on the phone without its internals', () => {
  expect(describeError(new OnDeviceAiError('tooLong', 'context'))).toMatch('長すぎて');
  expect(describeError(new OnDeviceAiError('failed', 'decoding'))).not.toMatch('decoding');
});
