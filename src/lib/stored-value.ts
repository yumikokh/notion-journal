/** One small value in AsyncStorage that screens and background work share. */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

type Listener = () => void;

export class StoredValue<T extends string | null> {
  private current: T | undefined; // undefined = not read yet
  private readonly listeners = new Set<Listener>();

  /** `parse` gets null when nothing is stored. */
  constructor(
    private readonly key: string,
    private readonly parse: (raw: string | null) => T,
  ) {}

  load = async (): Promise<T> => {
    if (this.current !== undefined) return this.current;
    let raw: string | null;
    try {
      raw = await AsyncStorage.getItem(this.key);
    } catch {
      return this.parse(null); // not remembered, so the next one tries again
    }
    // A save may have landed while the read was in flight.
    const saved = this.peek();
    if (saved !== undefined) return saved;
    const stored = this.parse(raw);
    this.publish(stored);
    return stored;
  };

  save = async (next: T): Promise<void> => {
    if (next === null) await AsyncStorage.removeItem(this.key);
    else await AsyncStorage.setItem(this.key, next);
    this.publish(next);
  };

  /** Synchronous view for `useSyncExternalStore`; undefined until first read. */
  peek = (): T | undefined => this.current;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Test helper — forget the in-memory copy between cases. */
  reset = (): void => {
    this.current = undefined;
  };

  private publish(next: T): void {
    this.current = next;
    this.listeners.forEach((listener) => listener());
  }
}

/** The value, kept up to date; undefined while it is being read. */
export function useStoredValue<T extends string | null>(value: StoredValue<T>): T | undefined {
  useEffect(() => {
    void value.load();
  }, [value]);
  return useSyncExternalStore(value.subscribe, value.peek);
}
