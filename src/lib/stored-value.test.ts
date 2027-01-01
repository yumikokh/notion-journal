import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, expect, it, jest } from '@jest/globals';

import { StoredValue } from './stored-value';

const make = () => new StoredValue<'a' | 'b'>('key', (raw) => (raw === 'b' ? 'b' : 'a'));

beforeEach(() => AsyncStorage.clear());

it('remembers what was saved, and tells who is listening', async () => {
  const value = make();
  const listener = jest.fn();
  value.subscribe(listener);
  expect(value.peek()).toBeUndefined();
  await value.save('b');
  expect(value.peek()).toBe('b');
  expect(listener).toHaveBeenCalledTimes(1);
  await expect(make().load()).resolves.toBe('b');
});

it('keeps a save that lands while the stored value is being read', async () => {
  const value = make();
  let finishReading!: (raw: string) => void;
  jest
    .mocked(AsyncStorage.getItem)
    .mockReturnValueOnce(new Promise((resolve) => (finishReading = resolve)));
  const loading = value.load();
  await value.save('b');
  finishReading('a');
  await expect(loading).resolves.toBe('b');
  expect(value.peek()).toBe('b');
});

it('tries again after a read that failed', async () => {
  await AsyncStorage.setItem('key', 'b');
  const value = make();
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('locked'));
  await expect(value.load()).resolves.toBe('a');
  await expect(value.load()).resolves.toBe('b');
});

it('removes the value when it is set to null', async () => {
  const value = new StoredValue<string | null>('key', (raw) => raw);
  await value.save('x');
  await value.save(null);
  expect(await AsyncStorage.getItem('key')).toBeNull();
  expect(value.peek()).toBeNull();
});
