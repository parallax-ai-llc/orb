import type {
  AirportDelayAlert,
  ListAirportDelaysRequest,
  ListAirportDelaysResponse,
  ServerContext,
} from '../../../../src/generated/server/worldmonitor/aviation/v1/service_server';
import { FAA_AIRPORTS, MONITORED_AIRPORTS } from '../../../../src/config/airports';
import { getCachedJson } from '../../../_shared/cache';
import { markNoCacheResponse } from '../../../_shared/response-headers';

/** FAA status of the monitored US airports. Airports without a delay are listed as normal. */
export async function listAirportDelays(
  ctx: ServerContext,
  _req: ListAirportDelaysRequest,
): Promise<ListAirportDelaysResponse> {
  const cached = (await getCachedJson('aviation:delays:faa:v1')) as { alerts: AirportDelayAlert[] } | null;
  if (!cached) {
    markNoCacheResponse(ctx.request);
    return { alerts: [] };
  }
  const delayed = new Set(cached.alerts.map((a) => a.iata));
  const normal = MONITORED_AIRPORTS.filter((a) => FAA_AIRPORTS.includes(a.iata) && !delayed.has(a.iata)).map((a): AirportDelayAlert => ({
    id: `status-${a.iata}`,
    iata: a.iata,
    icao: a.icao,
    name: a.name,
    city: a.city,
    country: a.country,
    location: { latitude: a.lat, longitude: a.lon },
    region: 'AIRPORT_REGION_AMERICAS',
    delayType: 'FLIGHT_DELAY_TYPE_GENERAL',
    severity: 'FLIGHT_DELAY_SEVERITY_NORMAL',
    avgDelayMinutes: 0,
    delayedFlightsPct: 0,
    cancelledFlights: 0,
    totalFlights: 0,
    reason: 'Normal operations',
    source: 'FLIGHT_DELAY_SOURCE_FAA',
    updatedAt: Date.now(),
  }));
  return { alerts: [...cached.alerts, ...normal] };
}
