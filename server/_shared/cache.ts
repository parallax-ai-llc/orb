/**
 * Cache used by the RPC handlers. Keys listed in server/live are filled from
 * their source on demand; every other key holds what a handler stored.
 */
import { liveGet } from '../live';
import { edgeCacheSet } from '../live/edge-cache';

const EMPTY = '__ORB_EMPTY__';
const inflight = new Map<string, Promise<unknown>>();

export function getCachedJson(key: string): Promise<unknown | null> {
  return liveGet(key);
}

export function setCachedJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  return edgeCacheSet(key, value, ttlSeconds);
}

/** Runs the fetcher on a miss. Calls that miss together share one run. */
export async function cachedFetchJson<T extends object>(
  key: string,
  ttlSeconds: number | ((value: T) => number),
  fetcher: () => Promise<T | null>,
  emptyTtlSeconds = 120,
): Promise<T | null> {
  const cached = await getCachedJson(key);
  if (cached === EMPTY) return null;
  if (cached !== null) return cached as T;

  const running = inflight.get(key);
  if (running) return running as Promise<T | null>;

  const task = fetcher()
    .then(async (result) => {
      const ttl = result === null ? emptyTtlSeconds : typeof ttlSeconds === 'function' ? ttlSeconds(result) : ttlSeconds;
      await setCachedJson(key, result ?? EMPTY, ttl);
      return result;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, task);
  return task;
}
