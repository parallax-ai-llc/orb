import { toApiUrl } from '@/services/runtime';

/** Reads one of the feeds served by api/live/[feed].ts. */
export async function fetchLiveFeed<T>(name: string, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(30_000);
  const response = await fetch(toApiUrl(`/api/live/${name}`), {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.json() as Promise<T>;
}
