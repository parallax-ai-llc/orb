/**
 * Live sources behind the cache keys the RPC handlers read.
 *
 * World Monitor fills these keys from scheduled seed jobs and Redis. Orb runs
 * neither, so a missing key is fetched here on demand, kept in the edge cache
 * and served stale for a while when its source fails.
 */
import { edgeCacheGet, edgeCacheSet } from './edge-cache';
import * as conflict from './conflict';
import * as economy from './economy';
import * as hazards from './hazards';
import * as pan from './pan';
import * as registries from './registries';
import * as signals from './signals';

interface LiveSource {
  /** Seconds a copy is served before the source is asked again. */
  ttl: number;
  load: () => Promise<unknown>;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const STALE_SECONDS = 24 * HOUR;
const FAILURE_PAUSE_MS = 60_000;

/** Reads another live key, so derived keys share one upstream request. */
const from = <T>(key: string, map: (value: T) => unknown) => async () => {
  const value = await liveGet(key);
  if (value == null) throw new Error(`${key} is unavailable`);
  return map(value as T);
};

const crypto = (map: (book: economy.CryptoBook) => unknown): LiveSource => ({ ttl: 5 * MINUTE, load: from('live:crypto-book', map) });
const theaters: LiveSource = {
  ttl: 5 * MINUTE,
  load: from<Awaited<ReturnType<typeof conflict.militaryFlights>>>('military:flights:v1', ({ flights }) => conflict.theaterPosture(flights)),
};

export const LIVE_SOURCES: Record<string, LiveSource> = {
  'seismology:earthquakes:v1': { ttl: 5 * MINUTE, load: hazards.earthquakes },
  'natural:events:v1': { ttl: 15 * MINUTE, load: hazards.naturalEvents },
  'weather:alerts:v1': { ttl: 5 * MINUTE, load: hazards.weatherAlerts },
  'wildfire:fires:v1': { ttl: HOUR, load: hazards.fires },
  'climate:anomalies:v2': { ttl: 12 * HOUR, load: hazards.climateAnomalies },
  'radiation:observations:v1': { ttl: HOUR, load: hazards.radiation },
  'health:disease-outbreaks:v1': { ttl: 6 * HOUR, load: hazards.diseaseOutbreaks },

  'conflict:ucdp-events:v1': { ttl: 12 * HOUR, load: conflict.ucdpEvents },
  'unrest:events:v1': { ttl: 15 * MINUTE, load: conflict.unrestEvents },
  'military:flights:v1': { ttl: 5 * MINUTE, load: conflict.militaryFlights },
  'theater-posture:sebuf:v1': theaters,
  'maritime:snapshot:v1': { ttl: 5 * MINUTE, load: conflict.vesselSnapshot },
  'sanctions:pressure:v1': { ttl: 24 * HOUR, load: conflict.sanctionsPressure },
  'intelligence:advisories:v1': { ttl: 3 * HOUR, load: conflict.securityAdvisories },
  'aviation:delays:faa:v1': { ttl: 5 * MINUTE, load: conflict.faaDelays },
  'intelligence:satellites:tle:v1': { ttl: 6 * HOUR, load: conflict.satellites },

  'live:crypto-book': { ttl: 5 * MINUTE, load: economy.cryptoBook },
  'market:crypto:v1': crypto(economy.cryptoQuotes),
  'market:crypto-sectors:v1': crypto(economy.cryptoSectors),
  'market:defi-tokens:v1': crypto((b) => economy.tokenList('defi', b)),
  'market:ai-tokens:v1': crypto((b) => economy.tokenList('ai', b)),
  'market:other-tokens:v1': crypto((b) => economy.tokenList('other', b)),
  'market:stablecoins:v1': crypto(economy.stablecoinMarkets),
  'market:cot:v1': { ttl: 12 * HOUR, load: economy.cotPositioning },
  'economic:yield-curve-eu:v1': { ttl: 6 * HOUR, load: economy.euYieldCurve },
  'economic:ecb-fx-rates:v1': { ttl: 6 * HOUR, load: economy.ecbFxRates },
  'economic:national-debt:v1': { ttl: 24 * HOUR, load: economy.nationalDebt },
  'economic:fao-ffpi:v1': { ttl: 24 * HOUR, load: economy.faoFoodPrices },
  'economic:worldbank-techreadiness:v1': { ttl: 7 * 24 * HOUR, load: economy.techReadiness },
  'economic:worldbank-renewable:v1': { ttl: 7 * 24 * HOUR, load: economy.renewableElectricity },
  'live:treasury-curve': { ttl: 3 * HOUR, load: economy.treasuryCurve },
  ...Object.fromEntries(economy.TREASURY_SERIES.map((id): [string, LiveSource] => [`economic:fred:v1:${id}:0`, {
    ttl: 3 * HOUR,
    load: from<economy.TreasuryBook>('live:treasury-curve', (book) => ({ series: book[id] })),
  }])),
  'live:gas-storage': { ttl: 6 * HOUR, load: economy.naturalGasStorage },

  'energy:pipelines:gas:v1': { ttl: 24 * HOUR, load: registries.gasPipelines },
  'energy:pipelines:oil:v1': { ttl: 24 * HOUR, load: registries.oilPipelines },
  'energy:storage-facilities:v1': { ttl: 24 * HOUR, load: registries.storageFacilities },

  'live:kev': { ttl: 3 * HOUR, load: signals.exploitedVulnerabilities },
  'live:space-weather': { ttl: 10 * MINUTE, load: signals.spaceWeather },

  'live:pan-timeline': { ttl: 10 * MINUTE, load: pan.panTimeline },
  'live:pan-deals': { ttl: 30 * MINUTE, load: pan.panDeals },
  ...Object.fromEntries(Object.keys(pan.PAN_TOPICS).map((topic): [string, LiveSource] => [`live:pan-topic:${topic}`, {
    ttl: 30 * MINUTE, load: () => pan.panTopic(topic),
  }])),
  ...Object.fromEntries(['full', 'tech', 'finance', 'commodity', 'energy'].map((variant): [string, LiveSource] => [`news:insights:v1:${variant}`, {
    ttl: 10 * MINUTE,
    load: from<Awaited<ReturnType<typeof pan.panTimeline>>>('live:pan-timeline', (timeline) => pan.panInsights(timeline, variant)),
  }])),
};

export async function liveStatus(key: string): Promise<'fresh' | 'stale' | 'empty'> {
  const hit = await edgeCacheGet(key);
  return hit ? (hit.fresh ? 'fresh' : 'stale') : 'empty';
}

const inflight = new Map<string, Promise<unknown>>();
const pausedUntil = new Map<string, number>();

async function refresh(key: string, source: LiveSource): Promise<unknown> {
  const running = inflight.get(key);
  if (running) return running;
  const task = source.load()
    .then(async (value) => {
      await edgeCacheSet(key, value, source.ttl, STALE_SECONDS);
      return value;
    })
    .catch((error: unknown) => {
      pausedUntil.set(key, Date.now() + FAILURE_PAUSE_MS);
      console.warn(`[live] ${key}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, task);
  return task;
}

/** Value of a live key, or null when it has no source or the source has never answered. */
export async function liveGet(key: string, options: { cachedOnly?: boolean } = {}): Promise<unknown> {
  const hit = await edgeCacheGet(key);
  if (hit?.fresh) return hit.value;
  const source = LIVE_SOURCES[key];
  if (options.cachedOnly || !source || (pausedUntil.get(key) ?? 0) > Date.now()) return hit?.value ?? null;
  return (await refresh(key, source)) ?? hit?.value ?? null;
}
