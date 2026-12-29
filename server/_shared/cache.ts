/**
 * Cache used by the RPC handlers. Keys listed in server/live are filled from
 * their source on demand; every other key holds what a handler stored.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { liveGet } from '../live';
import { edgeCacheGet, edgeCacheSet } from '../live/edge-cache';

const EMPTY = '__ORB_EMPTY__';
const inflight = new Map<string, Promise<unknown>>();

export function getCachedJson(key: string): Promise<unknown | null> {
  return liveGet(key);
}

export function setCachedJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  return edgeCacheSet(key, value, ttlSeconds);
}

/** The current request's waitUntil, which keeps a task alive after the response is sent. */
export const background = new AsyncLocalStorage<(task: Promise<unknown>) => void>();

/**
 * Runs the fetcher on a miss. Calls that miss together share one run.
 * With staleSeconds, an expired value is returned at once and renewed in the background.
 */
export async function cachedFetchJson<T extends object>(
  key: string,
  ttlSeconds: number | ((value: T) => number),
  fetcher: () => Promise<T | null>,
  emptyTtlSeconds = 120,
  staleSeconds = 0,
): Promise<T | null> {
  const hit = staleSeconds > 0 ? await edgeCacheGet(key) : null;
  const cached = staleSeconds > 0 ? (hit?.fresh ? hit.value : null) : await getCachedJson(key);
  if (cached === EMPTY) return null;
  if (cached !== null) return cached as T;

  const stale = hit && hit.value !== EMPTY ? (hit.value as T) : null;

  const running = inflight.get(key);
  if (running) return stale ?? (running as Promise<T | null>);

  const task = fetcher()
    .then(async (result) => {
      const ttl = result === null ? emptyTtlSeconds : typeof ttlSeconds === 'function' ? ttlSeconds(result) : ttlSeconds;
      // A failed renewal keeps the old value and tries again after the pause.
      if (result === null && stale) await edgeCacheSet(key, stale, ttl, staleSeconds);
      else await edgeCacheSet(key, result ?? EMPTY, ttl, result === null ? 0 : staleSeconds);
      return result;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, task);
  if (stale) {
    const renewal = task.catch((error: unknown) => console.warn(`[cache] ${key}: ${String(error)}`));
    background.getStore()?.(renewal);
    return stale;
  }
  return task;
}
