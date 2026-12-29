import { getCorsHeaders, isDisallowedOrigin } from './cors';

export function json(request: Request, body: unknown, status = 200, cacheControl = 'no-store'): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': cacheControl, ...getCorsHeaders(request) },
  });
}

/** Wraps a public GET route: answers preflight and refuses other origins and methods. */
export function publicGet(handler: (request: Request) => Response | Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    if (isDisallowedOrigin(request)) return json(request, { error: 'Origin not allowed' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: getCorsHeaders(request) });
    if (request.method !== 'GET') return json(request, { error: 'Method not allowed' }, 405);
    return handler(request);
  };
}
