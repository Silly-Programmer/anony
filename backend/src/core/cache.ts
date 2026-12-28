// In-memory read cache for the hot paths. One API instance only, like the rate limiters.
// Entries expire after a TTL and can be invalidated by key or prefix on writes.
export interface Cache<T> {
  get(key: string): T | undefined;
  set(key: string, value: T, ttlMs: number): void;
  delete(key: string): void;
  deletePrefix(prefix: string): void;
}

export function createCache<T>(maxEntries = 5000): Cache<T> {
  const store = new Map<string, { value: T; expires: number }>();
  return {
    get(key) {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (entry.expires < Date.now()) {
        store.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value, ttlMs) {
      // Bound memory: drop the oldest insertion when full.
      if (!store.has(key) && store.size >= maxEntries) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
      store.set(key, { value, expires: Date.now() + ttlMs });
    },
    delete(key) {
      store.delete(key);
    },
    deletePrefix(prefix) {
      for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
    },
  };
}
