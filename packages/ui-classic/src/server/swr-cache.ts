/**
 * An in-memory stale-while-revalidate cache for server data.
 *
 * Master data changes a few times a day, so a visitor should never wait on a refetch:
 * a fresh entry is served as is; a stale one (past `freshMs`, within `staleMs` more) is
 * served at once while one background load refreshes it; only a missing or expired entry
 * makes the caller wait. Concurrent callers of the same key share one load.
 *
 * A failed refresh keeps the last good value until it expires and retries after `failureMs`.
 * A failure with no good value to fall back on is remembered for `failureMs`, so a dead source
 * does not cost a request per page view: until then `get` answers with the same failure (the
 * remembered rejection, or the value `isFailure` flagged) without calling the loader.
 */

export type SwrCacheOptions<T> = {
  /** How long a loaded value is served without a refresh. */
  freshMs: number;
  /** How long after `freshMs` the value is still served while it refreshes. */
  staleMs: number;
  /** How long a failure is remembered (and the retry delay after a failed refresh). */
  failureMs?: number;
  /** Entries beyond this are dropped, least recently read or written first. */
  maxEntries?: number;
  /** A resolved value that counts as a failure (for loaders that return `null` on error). */
  isFailure?: (value: T) => boolean;
  now?: () => number;
};

type Entry<T> = {
  /** Set for a remembered failure; `get` rejects with it. */
  error?: { reason: unknown };
  value?: T;
  failed: boolean;
  freshUntil: number;
  staleUntil: number;
};

export type SwrCache<T> = {
  /** The cached value for `key`, loading it with `load` when needed. */
  get: (key: string, load: () => Promise<T>) => Promise<T>;
  /** The cached value without loading, or `undefined`. Expired entries count as absent. */
  peek: (key: string) => T | undefined;
  delete: (key: string) => void;
  clear: () => void;
  readonly size: number;
};

export const createSwrCache = <T>(options: SwrCacheOptions<T>): SwrCache<T> => {
  const { freshMs, staleMs, failureMs = 60_000, maxEntries = 64, isFailure } = options;
  const now = options.now ?? Date.now;
  // A Map keeps insertion order; re-inserting on every read and write makes it recency order.
  const entries = new Map<string, Entry<T>>();
  const inFlight = new Map<string, Promise<T>>();

  const remember = (key: string, entry: Entry<T>): void => {
    entries.delete(key);
    entries.set(key, entry);
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
  };

  const settle = (entry: Entry<T>): Promise<T> =>
    entry.error ? Promise.reject(entry.error.reason) : Promise.resolve(entry.value as T);

  const load = (key: string, loader: () => Promise<T>): Promise<T> => {
    const pending = inFlight.get(key);
    if (pending) return pending;

    // A load that settles after `delete(key)` or `clear()` still answers its callers but must
    // not write the cache: it no longer owns the key, and a newer load may.
    const store = (entry: Entry<T>): Entry<T> => {
      if (inFlight.get(key) === request) remember(key, entry);
      return entry;
    };

    const run = async (): Promise<T> => {
      const previous = entries.get(key);
      const goodPrevious = previous && !previous.failed ? previous : undefined;
      const fallBack = (at: number): Entry<T> | undefined => {
        if (!goodPrevious || goodPrevious.staleUntil <= at) return undefined;
        // Retry after `failureMs`, but never serve the kept value past its own expiry.
        return store({
          ...goodPrevious,
          freshUntil: Math.min(at + failureMs, goodPrevious.staleUntil)
        });
      };
      const failed = (at: number, failure: Pick<Entry<T>, "error" | "value">): Entry<T> =>
        store({ ...failure, failed: true, freshUntil: at + failureMs, staleUntil: at + failureMs });
      try {
        const value = await loader();
        const at = now();
        if (isFailure?.(value)) return settle(fallBack(at) ?? failed(at, { value }));
        store({
          value,
          failed: false,
          freshUntil: at + freshMs,
          staleUntil: at + freshMs + staleMs
        });
        return value;
      } catch (error) {
        const at = now();
        return settle(fallBack(at) ?? failed(at, { error: { reason: error } }));
      }
    };

    // The loader starts a microtask later so that a synchronous throw settles a request that is
    // already registered, and the registration is cleared only if it is still this request's.
    const request: Promise<T> = Promise.resolve()
      .then(run)
      .finally(() => {
        if (inFlight.get(key) === request) inFlight.delete(key);
      });
    inFlight.set(key, request);
    return request;
  };

  return {
    get: (key, loader) => {
      const entry = entries.get(key);
      const at = now();
      if (entry && entry.freshUntil > at) {
        remember(key, entry);
        return settle(entry);
      }
      if (entry && !entry.failed && entry.staleUntil > at) {
        remember(key, entry);
        // Served stale; the refresh runs in the background and its errors stay there.
        load(key, loader).catch(() => undefined);
        return settle(entry);
      }
      return load(key, loader);
    },
    peek: (key) => {
      const entry = entries.get(key);
      return entry && !entry.error && entry.staleUntil > now() ? entry.value : undefined;
    },
    delete: (key) => {
      entries.delete(key);
      inFlight.delete(key);
    },
    clear: () => {
      entries.clear();
      inFlight.clear();
    },
    get size() {
      return entries.size;
    }
  };
};
