export const config = { runtime: 'edge' };

import { json, publicGet } from '../server/http';
import { liveGet } from '../server/live';

/** Name the page asks for -> live cache key. */
const FAST = {
  earthquakes: 'seismology:earthquakes:v1',
  serviceStatuses: 'infra:service-statuses:v1',
  theaterPosture: 'theater-posture:sebuf:v1',
  flightDelays: 'aviation:delays:faa:v1',
  insights: 'news:insights:v1:full',
  weatherAlerts: 'weather:alerts:v1',
};
const SLOW = {
  climateAnomalies: 'climate:anomalies:v2',
  radiationWatch: 'radiation:observations:v1',
  wildfires: 'wildfire:fires:v1',
  techReadiness: 'economic:worldbank-techreadiness:v1',
  renewableEnergy: 'economic:worldbank-renewable:v1',
  naturalEvents: 'natural:events:v1',
  cryptoQuotes: 'market:crypto:v1',
  cryptoSectors: 'market:crypto-sectors:v1',
  defiTokens: 'market:defi-tokens:v1',
  aiTokens: 'market:ai-tokens:v1',
  otherTokens: 'market:other-tokens:v1',
  stablecoinMarkets: 'market:stablecoins:v1',
  unrestEvents: 'unrest:events:v1',
  ucdpEvents: 'conflict:ucdp-events:v1',
  securityAdvisories: 'intelligence:advisories:v1',
  sanctionsPressure: 'sanctions:pressure:v1',
  faoFoodPriceIndex: 'economic:fao-ffpi:v1',
  nationalDebt: 'economic:national-debt:v1',
  diseaseOutbreaks: 'health:disease-outbreaks:v1',
};
const ALL: Record<string, string> = {
  ...FAST,
  ...SLOW,
  insightsTech: 'news:insights:v1:tech',
  insightsFinance: 'news:insights:v1:finance',
  insightsCommodity: 'news:insights:v1:commodity',
  insightsEnergy: 'news:insights:v1:energy',
};

/**
 * First paint data. `?tier=` returns only what is already cached, so the page
 * never waits for a slow source; `?keys=` fetches the named entries.
 */
export default publicGet(async (request) => {
  const params = new URL(request.url).searchParams;
  const tier = params.get('tier');
  const registry: Record<string, string> = tier === 'fast' ? FAST : tier === 'slow' ? SLOW
    : Object.fromEntries((params.get('keys') ?? '').split(',').filter((k) => ALL[k] !== undefined).map((k) => [k, ALL[k]!]));
  const names = Object.keys(registry);
  if (names.length === 0) return json(request, { error: 'Pass tier=fast, tier=slow or keys=<name,...>' }, 400);

  const values = await Promise.all(names.map((name) => liveGet(registry[name]!, { cachedOnly: Boolean(tier) })));
  const data: Record<string, unknown> = {};
  const missing: string[] = [];
  names.forEach((name, i) => { if (values[i] == null) missing.push(name); else data[name] = values[i]; });
  return json(request, { data, missing }, 200, missing.length ? 'public, max-age=15' : 'public, max-age=60');
});
