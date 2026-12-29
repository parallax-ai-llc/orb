// Cloudflare Worker for orb.parallax.kr.
// - /api/* runs the handlers in api/ (routes.generated.ts).
// - Everything else is the Vite build in dist/ (ASSETS), with index.html as
//   the SPA fallback.
import { background } from '../server/_shared/cache';
import { API_ROUTES, type ApiRoute } from './routes.generated';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

function matchRoute(pathname: string): ApiRoute | null {
  const parts = pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  for (const route of API_ROUTES) {
    if (route.segments.length !== parts.length) continue;
    if (route.segments.every((s, i) => s.startsWith('[') || s === parts[i])) return route;
  }
  return null;
}

async function handleApi(pathname: string, request: Request): Promise<Response> {
  const handler = matchRoute(pathname)?.mod.default;
  if (typeof handler !== 'function') return new Response('Not Found', { status: 404 });
  return (handler as (request: Request) => Response | Promise<Response>)(request);
}

// Paths that must answer 404 when the file is missing instead of the page.
const NO_SPA_FALLBACK =
  /^\/(api|assets|favico|map-styles|data|textures|sw\.js|workbox-[a-f0-9]+\.js|manifest\.webmanifest|offline\.html|site\.webmanifest|robots\.txt|llms\.txt|\.well-known)/;

const IMMUTABLE = /^\/(assets|map-styles|data|textures)\//;

function applyHeaders(pathname: string, response: Response): Response {
  const res = new Response(response.body, response);
  const h = res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (pathname.startsWith('/api/')) return res;
  const isHtml = (h.get('content-type') ?? '').startsWith('text/html');
  if (pathname === '/offline.html') {
    h.set('Cache-Control', 'public, max-age=86400');
  } else if (pathname === '/' || pathname === '/index.html' || isHtml) {
    h.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  } else if (IMMUTABLE.test(pathname)) {
    h.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (pathname.startsWith('/favico/')) {
    h.set('Cache-Control', 'public, max-age=604800');
  }
  if (pathname === '/sitemap.xml' && !isHtml) h.set('Content-Type', 'application/xml; charset=utf-8');
  return res;
}

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil(task: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/security.txt') {
      return Response.redirect(new URL('/.well-known/security.txt', url).toString(), 308);
    }
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return applyHeaders(pathname, await background.run((task) => ctx.waitUntil(task), () => handleApi(pathname, request)));
    }

    // html_handling is "none" (so /offline.html is served as is) and "/" maps to index.html here.
    const assetUrl = pathname === '/' ? new URL('/index.html', url) : url;
    let response = await env.ASSETS.fetch(new Request(assetUrl, request));
    if (response.status === 404 && !NO_SPA_FALLBACK.test(pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      response = await env.ASSETS.fetch(new Request(new URL('/index.html', url), request));
    }
    return applyHeaders(pathname, response);
  },
};
