export const config = { runtime: 'edge' };

import { getCorsHeaders } from '../server/cors';
import { json, publicGet } from '../server/http';
import allowedDomains from './_rss-allowed-domains.js';

const ALLOWED = new Set(allowedDomains.map((d: string) => d.replace(/^www\./, '')));
const isAllowed = (url: URL) => url.protocol === 'https:' && ALLOWED.has(url.hostname.replace(/^www\./, ''));

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/rss+xml, application/xml, text/xml, */*',
  'Accept-Language': 'en-US,en;q=0.9',
};
const MAX_REDIRECTS = 3;

/** Follows redirects by hand so every hop is checked against the domain list. */
async function fetchFeed(start: URL): Promise<Response> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(url, {
      headers: HEADERS,
      redirect: 'manual',
      signal: AbortSignal.timeout(url.hostname === 'news.google.com' ? 20_000 : 12_000),
    });
    const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
    if (!location) return response;
    url = new URL(location, url);
    if (!isAllowed(url)) throw new Error('Redirect to a domain that is not allowed');
  }
  throw new Error('Too many redirects');
}

export default publicGet(async (request) => {
  let feed: URL;
  try {
    feed = new URL(new URL(request.url).searchParams.get('url') ?? '');
  } catch {
    return json(request, { error: 'Missing or invalid url parameter' }, 400);
  }
  if (!isAllowed(feed)) return json(request, { error: 'Domain not allowed' }, 403);
  try {
    const response = await fetchFeed(feed);
    return new Response(await response.text(), {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/xml',
        'Cache-Control': response.ok ? 'public, max-age=300' : 'public, max-age=15',
        ...getCorsHeaders(request),
      },
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    return json(request, { error: timedOut ? 'Feed timeout' : 'Failed to fetch feed' }, timedOut ? 504 : 502);
  }
});
