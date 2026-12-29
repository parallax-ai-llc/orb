#!/usr/bin/env node
// Checks that every live source returns real data, not just HTTP 200.
//   npm run dev            (in another terminal)
//   npm run test:live      [base URL, default http://localhost:3000]
const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const TIMEOUT_MS = 60_000;

/** [POST ]path[ body] -> the list (or value) that must not be empty */
const PROBES = {
  '/api/seismology/v1/list-earthquakes': (d) => d.earthquakes,
  '/api/natural/v1/list-natural-events': (d) => d.events,
  '/api/wildfire/v1/list-fire-detections': (d) => d.fireDetections,
  '/api/climate/v1/list-climate-anomalies': (d) => d.anomalies,
  '/api/radiation/v1/list-radiation-observations': (d) => d.observations,
  '/api/health/v1/list-disease-outbreaks': (d) => d.outbreaks,
  '/api/conflict/v1/list-ucdp-events': (d) => d.events,
  '/api/unrest/v1/list-unrest-events': (d) => d.events,
  '/api/military/v1/list-military-flights?ne_lat=80&ne_lon=179&sw_lat=-60&sw_lon=-179': (d) => d.flights,
  '/api/military/v1/get-theater-posture': (d) => d.theaters,
  '/api/maritime/v1/get-vessel-snapshot': (d) => d.snapshot?.densityZones ?? d.snapshot,
  '/api/sanctions/v1/list-sanctions-pressure': (d) => d.countries,
  '/api/intelligence/v1/list-security-advisories': (d) => d.advisories,
  '/api/intelligence/v1/list-satellites': (d) => d.satellites,
  '/api/aviation/v1/list-airport-delays': (d) => d.alerts,
  'POST /api/economic/v1/get-fred-series-batch {"seriesIds":["DGS2","DGS10"]}': (d) => d.results,
  '/api/economic/v1/get-eu-yield-curve': (d) => Object.keys(d.data?.rates ?? {}),
  '/api/economic/v1/get-ecb-fx-rates': (d) => d.rates,
  '/api/economic/v1/get-national-debt': (d) => d.entries,
  '/api/economic/v1/get-fao-food-price-index': (d) => d.points,
  '/api/market/v1/list-crypto-quotes': (d) => d.quotes,
  '/api/market/v1/list-crypto-sectors': (d) => d.sectors,
  '/api/market/v1/list-stablecoin-markets': (d) => d.stablecoins,
  '/api/market/v1/get-cot-positioning': (d) => d.instruments,
  '/api/news/v1/list-feed-digest?variant=full&lang=en': (d) => Object.values(d.categories ?? {}).flatMap((c) => c.items ?? []),
  '/api/research/v1/list-tech-events': (d) => d.events,
  '/api/infrastructure/v1/list-service-statuses': (d) => d.statuses,
  '/api/displacement/v1/get-displacement-summary': (d) => d.summary?.countries,
  '/api/supply-chain/v1/list-pipelines': (d) => d.pipelines,
  '/api/supply-chain/v1/list-storage-facilities': (d) => d.facilities,
  '/api/live/pan-timeline': (d) => d.items,
  '/api/live/pan-deals': (d) => d.items,
  '/api/live/pan-topic-military': (d) => d.items,
  '/api/live/kev': (d) => d.items ?? d.vulnerabilities,
  '/api/live/space-weather': (d) => Object.keys(d),
  '/api/live/gas-storage': (d) => d.regions ?? Object.keys(d),
  '/api/bootstrap?keys=insights': (d) => d.data?.insights?.topStories,
  '/api/bootstrap?keys=techReadiness': (d) => d.data?.techReadiness,
  '/api/bootstrap?keys=renewableEnergy': (d) => d.data?.renewableEnergy?.regions ?? d.data?.renewableEnergy,
};

const size = (v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : v ? 1 : 0);

async function probe([spec, pick]) {
  const [, method = 'GET', path, body] = spec.match(/^(?:(POST) )?(\S+)(?: (.+))?$/);
  const started = Date.now();
  let line;
  let ok = false;
  try {
    const response = await fetch(base + path, { method, body, headers: { Origin: base, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const count = response.ok ? size(pick(await response.json())) : 0;
    ok = count > 0;
    line = `${response.status} ${String(count).padStart(5)} items`;
  } catch (error) {
    line = error.message;
  }
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${path.padEnd(62).slice(0, 62)} ${line} ${Date.now() - started}ms`);
  return ok;
}

const queue = Object.entries(PROBES);
const total = queue.length;
let failed = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) if (!(await probe(next))) failed++;
}));
console.log(`\n${total - failed}/${total} sources returned data`);
process.exitCode = failed ? 1 : 0;
