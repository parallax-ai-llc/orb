import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { background, cachedFetchJson } from '../../_shared/cache';
import { clearEdgeCacheForTests } from '../edge-cache';

beforeEach(() => { clearEdgeCacheForTests(); vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

const get = (fetcher: () => Promise<{ n: number } | null>, stale = 600) => cachedFetchJson('test:swr', 60, fetcher, 30, stale);

it('returns an expired value at once and renews it in the background', async () => {
  await get(async () => ({ n: 1 }));
  vi.advanceTimersByTime(61_000);

  let finish!: (value: { n: number }) => void;
  const tasks: Promise<unknown>[] = [];
  const answer = await background.run((t) => tasks.push(t), () => get(() => new Promise((r) => { finish = r; })));
  expect(answer).toEqual({ n: 1 });
  expect(tasks).toHaveLength(1);

  finish({ n: 2 });
  await tasks[0];
  expect(await get(async () => ({ n: 3 }))).toEqual({ n: 2 });
});

it('keeps the old value when the renewal finds nothing or fails', async () => {
  await get(async () => ({ n: 1 }));
  for (const fail of [async () => null, async () => { throw new Error('down'); }]) {
    vi.advanceTimersByTime(61_000);
    const tasks: Promise<unknown>[] = [];
    await background.run((t) => tasks.push(t), () => get(fail));
    expect(tasks).toHaveLength(1);
    await Promise.all(tasks);
    expect(await get(fail)).toEqual({ n: 1 });
  }
});

it('waits for the source when the value is too old or missing', async () => {
  await get(async () => ({ n: 1 }));
  vi.advanceTimersByTime(700_000);
  expect(await get(async () => ({ n: 2 }))).toEqual({ n: 2 });
});
