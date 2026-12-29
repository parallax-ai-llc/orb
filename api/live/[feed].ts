export const config = { runtime: 'edge' };

import { json, publicGet } from '../../server/http';
import { liveGet } from '../../server/live';

/** Public name -> cache key, and how long a browser may keep the answer. */
const FEEDS: Record<string, { key: string; maxAge: number }> = {
  'pan-timeline': { key: 'live:pan-timeline', maxAge: 300 },
  'pan-deals': { key: 'live:pan-deals', maxAge: 900 },
  'pan-topic-military': { key: 'live:pan-topic:military', maxAge: 900 },
  'pan-topic-cyber': { key: 'live:pan-topic:cyber', maxAge: 900 },
  'pan-topic-nuclear': { key: 'live:pan-topic:nuclear', maxAge: 900 },
  'pan-topic-sanctions': { key: 'live:pan-topic:sanctions', maxAge: 900 },
  'pan-topic-intelligence': { key: 'live:pan-topic:intelligence', maxAge: 900 },
  'pan-topic-maritime': { key: 'live:pan-topic:maritime', maxAge: 900 },
  kev: { key: 'live:kev', maxAge: 1800 },
  'space-weather': { key: 'live:space-weather', maxAge: 300 },
  'gas-storage': { key: 'live:gas-storage', maxAge: 3600 },
};

export default publicGet(async (request) => {
  const name = new URL(request.url).pathname.split('/').filter(Boolean).pop() ?? '';
  const feed = new Map(Object.entries(FEEDS)).get(name);
  if (!feed) return json(request, { error: 'Unknown feed' }, 404);
  const data = await liveGet(feed.key);
  if (data == null) return json(request, { error: 'Source unavailable' }, 502);
  return json(request, data, 200, `public, max-age=${feed.maxAge}`);
});
