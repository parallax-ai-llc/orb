export const config = { runtime: 'edge' };

import { cachedFetchJson } from '../server/_shared/cache';
import { json, publicGet } from '../server/http';
import { fetchJson } from '../server/live/http';

interface Place { country: string | null; code: string | null; displayName: string }

/** Country at a point, from OpenStreetMap Nominatim. Cached for a week on a 0.1 degree grid. */
export default publicGet(async (request) => {
  const params = new URL(request.url).searchParams;
  const lat = Number(params.get('lat') || NaN);
  const lon = Number(params.get('lon') || NaN);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) {
    return json(request, { error: 'valid lat (-90..90) and lon (-180..180) required' }, 400);
  }
  const [y, x] = [lat.toFixed(1), lon.toFixed(1)];
  try {
    const place = await cachedFetchJson<Place>(`geocode:${y},${x}`, 604_800, async () => {
      const data = await fetchJson<{ address?: { country?: string; country_code?: string }; display_name?: string }>(
        `https://nominatim.openstreetmap.org/reverse?lat=${y}&lon=${x}&format=json&zoom=3&accept-language=en`,
      );
      return {
        country: data.address?.country ?? null,
        code: data.address?.country_code?.toUpperCase() ?? null,
        displayName: data.display_name ?? '',
      };
    });
    return json(request, place, 200, 'public, max-age=86400');
  } catch {
    return json(request, { error: 'Nominatim request failed' }, 502);
  }
});
