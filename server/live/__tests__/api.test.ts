import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../../../worker/index';
import { clearEdgeCacheForTests } from '../edge-cache';

const call = (path: string, init?: RequestInit) =>
  worker.fetch(new Request(`https://orb.parallax.kr${path}`, init), {} as never);

afterEach(() => {
  vi.unstubAllGlobals();
  clearEdgeCacheForTests();
});

describe('api', () => {
  it('serves the page origin and refuses others', async () => {
    const path = '/api/supply-chain/v1/list-pipelines';
    expect((await call(path, { headers: { Origin: 'https://orb.parallax.kr' } })).status).toBe(200);
    expect((await call(path, { headers: { Origin: 'https://evil.example' } })).status).toBe(403);
  });

  it('never fetches a slow source for first paint', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const body = await (await call('/api/bootstrap?tier=slow')).json() as { data: object; missing: string[] };
    expect(body.data).toEqual({});
    expect(body.missing).toContain('wildfires');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('proxies only listed feed hosts, redirects included', async () => {
    const fetchSpy = vi.fn(async () => new Response(null, { status: 302, headers: { Location: 'https://169.254.169.254/' } }));
    vi.stubGlobal('fetch', fetchSpy);
    expect((await call('/api/rss-proxy?url=https%3A%2F%2Fevil.example%2Frss')).status).toBe(403);
    expect((await call('/api/rss-proxy?url=http%3A%2F%2Ffeeds.bbci.co.uk%2F')).status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await call('/api/rss-proxy?url=https%3A%2F%2Ffeeds.bbci.co.uk%2Frss.xml')).status).toBe(502);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('answers 404 for removed routes and unknown feeds', async () => {
    expect((await call('/api/polymarket')).status).toBe(404);
    expect((await call('/api/live/constructor')).status).toBe(404);
  });
});
