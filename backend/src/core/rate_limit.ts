/**
 * Fixed-window counter kept in memory. Good for one API instance only (ARCHITECTURE.md, section 7).
 * Memory is bounded: when full of live entries, unknown keys are refused rather than let through.
 */
export interface RateLimiter {
  /** Counts one attempt. Returns 0 if allowed, otherwise the seconds to wait. */
  hit(key: string): number;
}

export function createRateLimiter(options: {
  limit: number;
  window_seconds: number;
  max_keys: number;
  now?: () => number;
}): RateLimiter {
  const windows = new Map<string, { count: number; resets: number }>();
  const windowMs = options.window_seconds * 1000;
  const now = options.now ?? Date.now;
  let nextPrune = 0;

  return {
    hit(key) {
      const time = now();
      let entry = windows.get(key);
      if (!entry || entry.resets <= time) {
        if (!entry && windows.size >= options.max_keys) {
          // At most one full scan per second, so a flood cannot burn the CPU here.
          if (time >= nextPrune) {
            for (const [name, value] of windows) if (value.resets <= time) windows.delete(name);
            nextPrune = time + 1000;
          }
          if (windows.size >= options.max_keys) return options.window_seconds;
        }
        entry = { count: 0, resets: time + windowMs };
        windows.set(key, entry);
      }
      if (entry.count >= options.limit) return Math.ceil((entry.resets - time) / 1000);
      entry.count += 1;
      return 0;
    },
  };
}
