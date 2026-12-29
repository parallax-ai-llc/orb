/** Origins that may read the API from a browser. */
const PRODUCTION_ORIGINS: RegExp[] = [
  /^https:\/\/orb\.parallax\.kr$/,
  /^https:\/\/orb-web\.[a-z0-9-]+\.workers\.dev$/,
];
const LOCAL_ORIGINS: RegExp[] = [/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/];

export function isAllowedOrigin(origin: string, isProduction = process.env.NODE_ENV === 'production'): boolean {
  return [...PRODUCTION_ORIGINS, ...(isProduction ? [] : LOCAL_ORIGINS)].some((pattern) => pattern.test(origin));
}

/** The page's own origin is always fine, whatever host serves it. */
function isSameOrigin(request: Request, origin: string): boolean {
  return new URL(request.url).origin === origin;
}

export function getCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin') ?? '';
  const allowed = origin && (isSameOrigin(request, origin) || isAllowedOrigin(origin));
  return {
    'Access-Control-Allow-Origin': allowed ? origin : 'https://orb.parallax.kr',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '3600',
    Vary: 'Origin',
  };
}

export function isDisallowedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return Boolean(origin) && !isSameOrigin(request, origin!) && !isAllowedOrigin(origin!);
}
