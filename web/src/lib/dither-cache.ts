// Shares sampled dither levels between cover instances and evicts only covers nobody shows.
// DOM-free, so the browser renderer and the unit tests share one implementation.

/**
 * Sliders in the admin re-dither the same image many times, and one cover can appear on a page
 * more than once, so the expensive sampled grid is kept per key. Past MAX_CACHED entries the
 * oldest key that no mounted cover uses is dropped; a key in use is never evicted, because
 * nothing would sample it again and the cover would fall back to the grey photo for good.
 * When every key is in use the cache grows past the cap until covers unmount.
 */
export function createDitherCache<T>(maxCached: number) {
  const sampled = new Map<string, T>();
  const users = new Map<string, number>();
  const listeners = new Set<() => void>();

  /** Drops the oldest unused keys until the cache is within its cap (or only used keys remain). */
  const prune = (limit: number) => {
    for (const key of [...sampled.keys()]) {
      if (sampled.size <= limit) return;
      if (!users.get(key)) sampled.delete(key);
    }
  };

  return {
    get: (key: string) => sampled.get(key),
    has: (key: string) => sampled.has(key),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Marks a key as shown by a mounted cover; call the returned function on unmount. */
    retain(key: string) {
      users.set(key, (users.get(key) ?? 0) + 1);
      return () => {
        const count = (users.get(key) ?? 1) - 1;
        if (count > 0) users.set(key, count);
        else users.delete(key);
        prune(maxCached);
      };
    },
    remember(key: string, value: T) {
      // Replacing an existing key (two covers sampling at once) needs no room.
      if (!sampled.has(key)) prune(maxCached - 1);
      sampled.set(key, value);
      for (const listener of listeners) listener();
    },
  };
}
