export const config = { runtime: 'edge' };

import { json, publicGet } from '../server/http';
import { LIVE_SOURCES, liveStatus } from '../server/live';

/** Which live sources have a copy in this data centre's cache, and whether it is current. */
export default publicGet(async (request) => {
  const keys = Object.keys(LIVE_SOURCES);
  const states = await Promise.all(keys.map(liveStatus));
  const sources = Object.fromEntries(keys.map((key, i) => [key, states[i]!]));
  const count = (state: string) => states.filter((s) => s === state).length;
  return json(request, { status: 'ok', checkedAt: new Date().toISOString(), fresh: count('fresh'), stale: count('stale'), empty: count('empty'), sources });
});
