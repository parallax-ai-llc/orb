import type { MilitaryFlight, MilitaryFlightCluster, MilitaryAircraftType, MilitaryOperator } from '@/types';
import { createCircuitBreaker } from '@/utils';
import {
  MILITARY_HOTSPOTS,
  MILITARY_QUERY_REGIONS,
} from '@/config/military';
import {
  MilitaryServiceClient,
  type MilitaryFlight as ProtoMilitaryFlight,
  type MilitaryAircraftType as ProtoMilitaryAircraftType,
  type MilitaryOperator as ProtoMilitaryOperator,
} from '@/generated/client/worldmonitor/military/v1/service_client';
import { getRpcBaseUrl } from '@/services/rpc-client';

const militaryClient = new MilitaryServiceClient(getRpcBaseUrl(), {
  fetch: (...args) => globalThis.fetch(...args),
});

const AIRCRAFT_TYPE_REVERSE: Partial<Record<ProtoMilitaryAircraftType, MilitaryAircraftType>> = {
  MILITARY_AIRCRAFT_TYPE_FIGHTER: 'fighter',
  MILITARY_AIRCRAFT_TYPE_BOMBER: 'bomber',
  MILITARY_AIRCRAFT_TYPE_TRANSPORT: 'transport',
  MILITARY_AIRCRAFT_TYPE_TANKER: 'tanker',
  MILITARY_AIRCRAFT_TYPE_AWACS: 'awacs',
  MILITARY_AIRCRAFT_TYPE_RECONNAISSANCE: 'reconnaissance',
  MILITARY_AIRCRAFT_TYPE_HELICOPTER: 'helicopter',
  MILITARY_AIRCRAFT_TYPE_DRONE: 'drone',
  MILITARY_AIRCRAFT_TYPE_PATROL: 'patrol',
  MILITARY_AIRCRAFT_TYPE_SPECIAL_OPS: 'special_ops',
  MILITARY_AIRCRAFT_TYPE_VIP: 'vip',
};

const OPERATOR_REVERSE: Partial<Record<ProtoMilitaryOperator, MilitaryOperator>> = {
  MILITARY_OPERATOR_USAF: 'usaf',
  MILITARY_OPERATOR_USN: 'usn',
  MILITARY_OPERATOR_USMC: 'usmc',
  MILITARY_OPERATOR_USA: 'usa',
  MILITARY_OPERATOR_RAF: 'raf',
  MILITARY_OPERATOR_RN: 'rn',
  MILITARY_OPERATOR_FAF: 'faf',
  MILITARY_OPERATOR_GAF: 'gaf',
  MILITARY_OPERATOR_PLAAF: 'plaaf',
  MILITARY_OPERATOR_PLAN: 'plan',
  MILITARY_OPERATOR_VKS: 'vks',
  MILITARY_OPERATOR_IAF: 'iaf',
  MILITARY_OPERATOR_NATO: 'nato',
};

const CONFIDENCE_REVERSE: Record<string, 'high' | 'medium' | 'low'> = {
  MILITARY_CONFIDENCE_HIGH: 'high',
  MILITARY_CONFIDENCE_MEDIUM: 'medium',
  MILITARY_CONFIDENCE_LOW: 'low',
};

const CACHE_TTL = 2 * 60 * 1000;
let flightCache: { data: MilitaryFlight[]; timestamp: number } | null = null;

// Track flight history for trails
const flightHistory = new Map<string, { positions: [number, number][]; lastUpdate: number }>();
const HISTORY_MAX_POINTS = 20;
const HISTORY_CLEANUP_INTERVAL = 5 * 60 * 1000; // 5 minutes

function upsertFlightHistory(historyKey: string, lat: number, lon: number): [number, number][] {
  let history = flightHistory.get(historyKey);
  const now = Date.now();

  if (!history) {
    history = { positions: [], lastUpdate: now };
    flightHistory.set(historyKey, history);
  }

  history.positions.push([lat, lon]);
  if (history.positions.length > HISTORY_MAX_POINTS) {
    history.positions.shift();
  }
  history.lastUpdate = now;

  return history.positions;
}

// Circuit breaker for API calls
const breaker = createCircuitBreaker<{ flights: MilitaryFlight[]; clusters: MilitaryFlightCluster[] }>({
  name: 'Military Flight Tracking',
  maxFailures: 3,
  cooldownMs: 5 * 60 * 1000, // 5 minute cooldown
  cacheTtlMs: 10 * 60 * 1000,
  persistCache: true,
  revivePersistedData: (data) => ({
    ...data,
    flights: data.flights.map((f: MilitaryFlight) => ({
      ...f,
      lastSeen: f.lastSeen instanceof Date ? f.lastSeen : new Date(f.lastSeen as unknown as string),
    })),
  }),
});

function mapProtoFlight(pf: ProtoMilitaryFlight, nowDate: Date): MilitaryFlight | null {
  const lat = pf.location?.latitude;
  const lon = pf.location?.longitude;
  if (lat == null || lon == null) return null;

  const positions = upsertFlightHistory(pf.hexCode.toLowerCase(), lat, lon);

  return {
    id: pf.id,
    callsign: pf.callsign,
    hexCode: pf.hexCode,
    registration: pf.registration || undefined,
    aircraftType: AIRCRAFT_TYPE_REVERSE[pf.aircraftType] || 'unknown',
    aircraftModel: pf.aircraftModel || undefined,
    operator: OPERATOR_REVERSE[pf.operator] || 'other',
    operatorCountry: pf.operatorCountry,
    lat,
    lon,
    altitude: pf.altitude,
    heading: pf.heading,
    speed: pf.speed,
    verticalRate: pf.verticalRate || undefined,
    onGround: pf.onGround,
    squawk: pf.squawk || undefined,
    origin: pf.origin || undefined,
    destination: pf.destination || undefined,
    lastSeen: pf.lastSeenAt ? new Date(pf.lastSeenAt) : nowDate,
    firstSeen: pf.firstSeenAt ? new Date(pf.firstSeenAt) : undefined,
    track: positions.length > 1 ? [...positions] : undefined,
    confidence: CONFIDENCE_REVERSE[pf.confidence] || 'low',
    isInteresting: pf.isInteresting || undefined,
    note: pf.note || undefined,
    enriched: pf.enrichment ? {
      manufacturer: pf.enrichment.manufacturer || undefined,
      owner: pf.enrichment.owner || undefined,
      operatorName: pf.enrichment.operatorName || undefined,
      typeCode: pf.enrichment.typeCode || undefined,
      builtYear: pf.enrichment.builtYear || undefined,
      confirmedMilitary: pf.enrichment.confirmedMilitary,
      militaryBranch: pf.enrichment.militaryBranch || undefined,
    } : undefined,
  };
}

async function fetchViaProto(): Promise<MilitaryFlight[]> {
  // Iterate the same PACIFIC/WESTERN regions the server-side seed cron uses
  // so dashboard coverage matches the analytic pipeline. The proto handler
  // caches per-bbox, so parallel region calls warm independent cache keys.
  const results = await Promise.all(
    MILITARY_QUERY_REGIONS.map(async (region) => {
      try {
        const resp = await militaryClient.listMilitaryFlights({
          pageSize: 0,
          cursor: '',
          neLat: region.lamax,
          neLon: region.lomax,
          swLat: region.lamin,
          swLon: region.lomin,
          operator: '' as ProtoMilitaryOperator,
          aircraftType: '' as ProtoMilitaryAircraftType,
        });
        return resp.flights ?? [];
      } catch {
        return [];
      }
    }),
  );

  const now = new Date();
  const seen = new Set<string>();
  const flights: MilitaryFlight[] = [];

  for (const regionFlights of results) {
    for (const pf of regionFlights) {
      if (seen.has(pf.hexCode)) continue;
      seen.add(pf.hexCode);
      const mapped = mapProtoFlight(pf, now);
      if (mapped) flights.push(mapped);
    }
  }

  if (flights.length === 0) {
    throw new Error('No flights returned — upstream may be down');
  }

  return flights;
}


/**
 * Cluster nearby flights for map display
 */
function clusterFlights(flights: MilitaryFlight[]): MilitaryFlightCluster[] {
  const clusters: MilitaryFlightCluster[] = [];
  const processed = new Set<string>();

  // Check each hotspot for clusters
  for (const hotspot of MILITARY_HOTSPOTS) {
    const nearbyFlights = flights.filter((f) => {
      if (processed.has(f.id)) return false;
      const distance = Math.sqrt((f.lat - hotspot.lat) ** 2 + (f.lon - hotspot.lon) ** 2);
      return distance <= hotspot.radius;
    });

    if (nearbyFlights.length >= 2) {
      // Mark as processed
      nearbyFlights.forEach((f) => processed.add(f.id));

      // Calculate cluster center
      const avgLat = nearbyFlights.reduce((sum, f) => sum + f.lat, 0) / nearbyFlights.length;
      const avgLon = nearbyFlights.reduce((sum, f) => sum + f.lon, 0) / nearbyFlights.length;

      // Determine dominant operator
      const operatorCounts = new Map<MilitaryOperator, number>();
      for (const f of nearbyFlights) {
        operatorCounts.set(f.operator, (operatorCounts.get(f.operator) || 0) + 1);
      }
      let dominantOperator: MilitaryOperator | undefined;
      let maxCount = 0;
      for (const [op, count] of operatorCounts) {
        if (count > maxCount) {
          maxCount = count;
          dominantOperator = op;
        }
      }

      // Determine activity type
      const hasTransport = nearbyFlights.some((f) => f.aircraftType === 'transport' || f.aircraftType === 'tanker');
      const hasFighters = nearbyFlights.some((f) => f.aircraftType === 'fighter');
      const hasRecon = nearbyFlights.some((f) => f.aircraftType === 'reconnaissance' || f.aircraftType === 'awacs');

      let activityType: 'exercise' | 'patrol' | 'transport' | 'unknown' = 'unknown';
      if (hasFighters && hasRecon) activityType = 'exercise';
      else if (hasFighters || hasRecon) activityType = 'patrol';
      else if (hasTransport) activityType = 'transport';

      clusters.push({
        id: `cluster-${hotspot.name.toLowerCase().replace(/\s+/g, '-')}`,
        name: hotspot.name,
        lat: avgLat,
        lon: avgLon,
        flightCount: nearbyFlights.length,
        flights: nearbyFlights,
        dominantOperator,
        activityType,
      });
    }
  }

  return clusters;
}

/**
 * Clean up old flight history entries
 */
function cleanupFlightHistory(): void {
  const cutoff = Date.now() - HISTORY_CLEANUP_INTERVAL;
  for (const [key, history] of flightHistory) {
    if (history.lastUpdate < cutoff) {
      flightHistory.delete(key);
    }
  }
}

// Set up periodic cleanup
if (typeof window !== 'undefined') {
  setInterval(cleanupFlightHistory, HISTORY_CLEANUP_INTERVAL);
}

/**
 * Main function to fetch military flights
 */
export async function fetchMilitaryFlights(): Promise<{
  flights: MilitaryFlight[];
  clusters: MilitaryFlightCluster[];
}> {

  return breaker.execute(async () => {
    if (flightCache && Date.now() - flightCache.timestamp < CACHE_TTL) {
      const clusters = clusterFlights(flightCache.data);
      return { flights: flightCache.data, clusters };
    }

    const flights = await fetchViaProto();

    if (flights.length === 0) {
      throw new Error('No flights returned — upstream may be down');
    }

    // Update cache
    flightCache = { data: flights, timestamp: Date.now() };

    // Generate clusters
    const clusters = clusterFlights(flights);

    return { flights, clusters };
  }, { flights: [], clusters: [] });
}
