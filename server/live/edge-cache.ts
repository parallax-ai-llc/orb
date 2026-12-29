/**
 * Cache behind every API route.
 *
 * Two layers: a per-isolate Map and the Cloudflare Cache API, which is shared
 * by every isolate in a data centre. Outside Workers (vite dev, tests) only the
 * Map is used.
 */

interface Entry {
  value: unknown;
  /** Until this time the value is served as is. */
  freshUntil: number;
  /** Until this time the value may be served if the source fails. */
  staleUntil: number;
}

const MAX_MEMORY_ENTRIES = 600;
const memory = new Map<string, Entry>();

interface CacheLike {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

function sharedCache(): CacheLike | null {
  const c = (globalThis as { caches?: { default?: CacheLike } }).caches;
  return c?.default ?? null;
}

function cacheRequest(key: string): Request {
  return new Request(`https://orb-live-cache.invalid/v1/${encodeURIComponent(key)}`);
}

function remember(key: string, entry: Entry): void {
  memory.delete(key);
  memory.set(key, entry);
  if (memory.size > MAX_MEMORY_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
}

export interface CacheHit {
  value: unknown;
  fresh: boolean;
}

export async function edgeCacheGet(key: string): Promise<CacheHit | null> {
  const now = Date.now();
  const local = memory.get(key);
  if (local && local.freshUntil > now) return { value: local.value, fresh: true };

  const cache = sharedCache();
  if (cache) {
    try {
      const response = await cache.match(cacheRequest(key));
      if (response) {
        const entry = (await response.json()) as Entry;
        if (entry.staleUntil > now) {
          remember(key, entry);
          return { value: entry.value, fresh: entry.freshUntil > now };
        }
      }
    } catch {
      // A broken cache entry is the same as a miss.
    }
  }
  if (local && local.staleUntil > now) return { value: local.value, fresh: false };
  return null;
}

export async function edgeCacheSet(key: string, value: unknown, ttlSeconds: number, staleSeconds = 0): Promise<void> {
  const now = Date.now();
  const entry: Entry = {
    value,
    freshUntil: now + ttlSeconds * 1000,
    staleUntil: now + (ttlSeconds + staleSeconds) * 1000,
  };
  remember(key, entry);
  const cache = sharedCache();
  if (!cache) return;
  try {
    await cache.put(
      cacheRequest(key),
      new Response(JSON.stringify(entry), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${Math.max(1, Math.round(ttlSeconds + staleSeconds))}`,
        },
      }),
    );
  } catch {
    // The memory copy still serves this isolate.
  }
}

export function clearEdgeCacheForTests(): void {
  memory.clear();
}
