/**
 * HTTP layer in front of the RPC handlers.
 *
 * Every endpoint is public and read-only, so there are no keys or sessions: a
 * request passes an origin check, is matched to its handler and gets cache
 * headers. World Monitor's version of this file also handled API keys, paid
 * tiers and usage metering, which Orb does not have.
 */
import { createRouter, type RouteDescriptor } from './router';
import { getCorsHeaders, isDisallowedOrigin } from './cors';
import { mapErrorToResponse } from './error-mapper';
import { drainResponseHeaders } from './_shared/response-headers';
import type { ServerOptions } from '../src/generated/server/worldmonitor/seismology/v1/service_server';

export const serverOptions: ServerOptions = { onError: mapErrorToResponse };

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/** Seconds a browser may reuse an answer. Anything not listed gets five minutes. */
const MAX_AGE: Record<string, number> = {
  '/api/news/v1/list-feed-digest': 5 * MINUTE,
  '/api/military/v1/list-military-flights': 2 * MINUTE,
  '/api/maritime/v1/get-vessel-snapshot': 2 * MINUTE,
  '/api/wildfire/v1/list-fire-detections': 30 * MINUTE,
  '/api/climate/v1/list-climate-anomalies': 3 * HOUR,
  '/api/conflict/v1/list-ucdp-events': 3 * HOUR,
  '/api/sanctions/v1/list-sanctions-pressure': 6 * HOUR,
  '/api/displacement/v1/get-displacement-summary': 6 * HOUR,
  '/api/economic/v1/get-national-debt': 6 * HOUR,
  '/api/economic/v1/get-fao-food-price-index': 6 * HOUR,
  '/api/market/v1/get-cot-positioning': 3 * HOUR,
  '/api/supply-chain/v1/list-pipelines': 6 * HOUR,
  '/api/supply-chain/v1/list-storage-facilities': 6 * HOUR,
  '/api/research/v1/list-tech-events': 3 * HOUR,
};

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

export function createDomainGateway(routes: RouteDescriptor[]): (request: Request) => Promise<Response> {
  const router = createRouter(routes);

  return async function handler(request: Request): Promise<Response> {
    const cors = getCorsHeaders(request);
    if (isDisallowedOrigin(request)) return json({ error: 'Origin not allowed' }, 403, cors);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const { pathname } = new URL(request.url);
    const matched = router.match(request);
    if (!matched) {
      const allowed = router.allowedMethods(pathname);
      return allowed.length > 0
        ? json({ error: 'Method not allowed' }, 405, { ...cors, Allow: allowed.join(', ') })
        : json({ error: 'Not found' }, 404, cors);
    }

    let response: Response;
    try {
      response = await matched(request);
    } catch (error) {
      console.error('[gateway] Unhandled handler error:', error);
      return json({ message: 'Internal server error' }, 500, cors);
    }

    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries({ ...cors, ...drainResponseHeaders(request) })) headers.set(key, value);
    const body = await response.text();
    // Handlers report a missing source in the body or through X-No-Cache. Such answers must not stick.
    const failed = headers.has('X-No-Cache') || /"(?:upstreamUnavailable|unavailable)":true/.test(body);
    headers.delete('X-No-Cache');
    headers.set('Cache-Control', response.status === 200 && request.method === 'GET' && !failed
      ? `public, max-age=${MAX_AGE[pathname.replace(/\/+$/, '')] ?? 5 * MINUTE}`
      : 'no-store');
    return new Response(body, { status: response.status, headers });
  };
}
