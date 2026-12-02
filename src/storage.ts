import type { MonitorData, MonitorStorage } from './types.js';
/** Useful for tests and ephemeral installations; provide a durable adapter for persistence. */
export function createMemoryStorage(): MonitorStorage {
  let data: MonitorData | null = null;
  const locks = new Map<string, Promise<void>>();
  return {
    async read() { return structuredClone(data); },
    async write(value) { data = structuredClone(value); },
    async lock(name) {
      const previous = locks.get(name) ?? Promise.resolve();
      let unlock!: () => void;
      const current = new Promise<void>(resolve => { unlock = resolve; });
      locks.set(name, current);
      await previous;
      return () => { unlock(); if (locks.get(name) === current) locks.delete(name); };
    },
  };
}
