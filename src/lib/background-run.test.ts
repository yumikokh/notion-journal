import { beforeEach, expect, it, jest } from '@jest/globals';

import { onBackgroundRun } from './background-run';

let mockListener: () => void;
const mockFinish = jest.fn<() => Promise<void>>();
jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    addListener: (_: string, listener: () => void) => {
      mockListener = listener;
    },
    finish: () => mockFinish(),
  }),
}));

beforeEach(() => {
  mockFinish.mockReset().mockResolvedValue();
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

it('tells iOS it is done only when the work is, whether or not it worked', async () => {
  let done = () => {};
  onBackgroundRun(() => new Promise<void>((resolve) => (done = resolve)));
  mockListener();
  await settle();
  expect(mockFinish).not.toHaveBeenCalled();
  done();
  await settle();
  expect(mockFinish).toHaveBeenCalledTimes(1);

  onBackgroundRun(async () => Promise.reject(new Error('offline')));
  mockListener();
  await settle();
  expect(mockFinish).toHaveBeenCalledTimes(2);
});
