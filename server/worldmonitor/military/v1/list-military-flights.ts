import type {
  ListMilitaryFlightsRequest,
  ListMilitaryFlightsResponse,
  MilitaryFlight,
  ServerContext,
} from '../../../../src/generated/server/worldmonitor/military/v1/service_server';
import { getCachedJson } from '../../../_shared/cache';
import { markNoCacheResponse } from '../../../_shared/response-headers';

/** Aircraft flagged as military by adsb.lol, limited to the requested box. An empty box means the whole world. */
export async function listMilitaryFlights(
  ctx: ServerContext,
  req: ListMilitaryFlightsRequest,
): Promise<ListMilitaryFlightsResponse> {
  const cached = (await getCachedJson('military:flights:v1')) as { flights: MilitaryFlight[] } | null;
  if (!cached) {
    markNoCacheResponse(ctx.request);
    return { flights: [], clusters: [], pagination: undefined };
  }
  const world = !req.neLat && !req.neLon && !req.swLat && !req.swLon;
  const [south, north] = [Math.min(req.swLat, req.neLat), Math.max(req.swLat, req.neLat)];
  const [west, east] = [Math.min(req.swLon, req.neLon), Math.max(req.swLon, req.neLon)];
  const flights = world ? cached.flights : cached.flights.filter(({ location: l }) =>
    l && l.latitude >= south && l.latitude <= north && l.longitude >= west && l.longitude <= east);
  return { flights, clusters: [], pagination: undefined };
}
