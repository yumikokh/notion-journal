import { expect, it, jest } from '@jest/globals';

import { latestOnly } from './latest-only';

const settle = () => new Promise((resolve) => setImmediate(resolve));

it('runs one at a time, and skips what was overtaken', async () => {
  const finish: (() => void)[] = [];
  const run = jest.fn((_: number) => new Promise<void>((resolve) => finish.push(resolve)));
  const push = latestOnly(run);

  [1, 2, 3].forEach(push);
  expect(run.mock.calls).toEqual([[1]]);
  finish[0]();
  await settle();
  expect(run.mock.calls).toEqual([[1], [3]]);
  finish[1]();
  await settle();

  // Nothing is left over, and the next one starts right away.
  push(4);
  expect(run.mock.calls).toEqual([[1], [3], [4]]);
});

it('goes on after one that fails', async () => {
  const run = jest.fn(async (input: number) => {
    if (input === 1) throw new Error('no');
  });
  const push = latestOnly(run);
  push(1);
  push(2);
  await settle();
  push(3);
  expect(run.mock.calls).toEqual([[1], [2], [3]]);
});
