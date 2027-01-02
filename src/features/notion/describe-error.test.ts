import { expect, it, jest } from '@jest/globals';

import { AiError } from '@/lib/ai-error';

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
  expect(describeError(new AiError('device', 'tooLong', 'context'))).toMatch('長すぎて');
  expect(describeError(new AiError('device', 'failed', 'decoding'))).not.toMatch('decoding');
});

it('says which AI it was, and quotes Claude only when it turned the request down', () => {
  const claude = (code: AiError['code']) => describeError(new AiError('claude', code, 'the detail'));
  expect(claude('refused')).toMatch('Claude');
  expect(describeError(new AiError('device', 'refused', ''))).toMatch('iPhoneのAI');
  expect(claude('badKey')).toMatch('APIキー');
  expect(claude('noCredit')).toMatch('残高');
  expect(claude('offline')).toMatch('電波');
  expect(claude('offline')).not.toMatch('the detail');
  expect(claude('rejected')).toMatch('the detail');
});
