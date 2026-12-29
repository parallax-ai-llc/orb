/** Earthquakes, natural hazards, weather, fires, climate, radiation and disease. */
import type { ListEarthquakesResponse } from '../../src/generated/server/worldmonitor/seismology/v1/service_server';
import type { NaturalEvent } from '../../src/generated/server/worldmonitor/natural/v1/service_server';
import type { FireConfidence, FireDetection } from '../../src/generated/server/worldmonitor/wildfire/v1/service_server';
import type { ClimateAnomaly } from '../../src/generated/server/worldmonitor/climate/v1/service_server';
import type {
  ListRadiationObservationsResponse,
  RadiationObservation,
} from '../../src/generated/server/worldmonitor/radiation/v1/service_server';
import type { DiseaseOutbreakItem } from '../../src/generated/server/worldmonitor/health/v1/service_server';
import { countryCenter, countryCode } from './countries';
import { csvRecords, fetchJson, fetchText, round, xmlBlocks, xmlText } from './http';

const HOUR = 3_600_000;

// ---- USGS earthquakes (public domain) ----

interface UsgsFeed {
  features: Array<{
    id: string;
    properties: { place: string | null; mag: number | null; time: number; url: string; type: string };
    geometry: { coordinates: [number, number, number] };
  }>;
}

export async function earthquakes(): Promise<Pick<ListEarthquakesResponse, 'earthquakes'>> {
  const feed = await fetchJson<UsgsFeed>('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson');
  return {
    earthquakes: feed.features
      .filter((f) => f.properties.type === 'earthquake' && f.properties.mag != null)
      .map((f) => ({
        id: f.id,
        place: f.properties.place ?? 'Unknown location',
        magnitude: f.properties.mag!,
        depthKm: f.geometry.coordinates[2],
        location: { latitude: f.geometry.coordinates[1], longitude: f.geometry.coordinates[0] },
        occurredAt: f.properties.time,
        sourceUrl: f.properties.url,
      })),
  };
}

// ---- NASA EONET, GDACS, NOAA NHC and NOAA tsunami bulletins ----

const EONET_CATEGORIES = new Set([
  'severeStorms', 'wildfires', 'volcanoes', 'floods', 'landslides', 'drought', 'dustHaze',
  'snow', 'tempExtremes', 'seaLakeIce', 'waterColor', 'manmade',
]);

const event = (e: Omit<NaturalEvent, 'forecastTrack' | 'conePolygon' | 'pastTrack' | 'closed'>): NaturalEvent => ({
  ...e, closed: false, forecastTrack: [], conePolygon: [], pastTrack: [],
});

interface EonetFeed {
  events: Array<{
    id: string;
    title: string;
    description: string | null;
    categories: Array<{ id: string; title: string }>;
    sources: Array<{ id: string; url: string }>;
    geometry: Array<{ type: string; date: string; coordinates: [number, number]; magnitudeValue: number | null; magnitudeUnit: string | null }>;
  }>;
}

async function eonet(): Promise<NaturalEvent[]> {
  const feed = await fetchJson<EonetFeed>('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30');
  return feed.events.flatMap((e) => {
    const category = e.categories[0];
    const point = e.geometry[e.geometry.length - 1];
    if (!category || !EONET_CATEGORIES.has(category.id) || point?.type !== 'Point') return [];
    const date = Date.parse(point.date);
    if (category.id === 'wildfires' && Date.now() - date > 48 * HOUR) return [];
    return [event({
      id: e.id,
      title: e.title,
      description: e.description ?? '',
      category: category.id,
      categoryTitle: category.title,
      lat: point.coordinates[1],
      lon: point.coordinates[0],
      date,
      magnitude: point.magnitudeValue ?? 0,
      magnitudeUnit: point.magnitudeUnit ?? '',
      sourceUrl: e.sources[0]?.url ?? 'https://eonet.gsfc.nasa.gov/',
      sourceName: `EONET / ${e.sources[0]?.id ?? 'NASA'}`,
    })];
  });
}

const GDACS_TYPES: Record<string, { category: string; title: string }> = {
  EQ: { category: 'earthquakes', title: 'Earthquake' },
  FL: { category: 'floods', title: 'Flood' },
  TC: { category: 'severeStorms', title: 'Tropical Cyclone' },
  VO: { category: 'volcanoes', title: 'Volcano' },
  WF: { category: 'wildfires', title: 'Wildfire' },
  DR: { category: 'drought', title: 'Drought' },
};

interface GdacsFeed {
  features: Array<{
    geometry: { type: string; coordinates: [number, number] };
    properties: {
      eventtype: string; eventid: number; name: string; alertlevel: string; fromdate: string; todate: string;
      iscurrent: string; url?: { report?: string }; severitydata?: { severitytext?: string };
    };
  }>;
}

async function gdacs(): Promise<NaturalEvent[]> {
  const feed = await fetchJson<GdacsFeed>(
    'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=EQ;TC;FL;VO;WF;DR&alertlevel=orange;red',
  );
  const seen = new Set<string>();
  return feed.features.flatMap(({ geometry, properties: p }) => {
    const id = `gdacs-${p.eventtype}-${p.eventid}`;
    const type = GDACS_TYPES[p.eventtype];
    if (!type || geometry.type !== 'Point' || seen.has(id)) return [];
    if (Date.now() - Date.parse(`${p.todate}Z`) > 14 * 24 * HOUR) return [];
    seen.add(id);
    const severity = p.severitydata?.severitytext;
    return [event({
      id,
      title: `${p.alertlevel} alert: ${p.name}`,
      description: severity ? `${type.title}. ${severity}` : type.title,
      category: type.category,
      categoryTitle: type.title,
      lat: geometry.coordinates[1],
      lon: geometry.coordinates[0],
      date: Date.parse(`${p.fromdate}Z`),
      magnitude: 0,
      magnitudeUnit: '',
      sourceUrl: p.url?.report ?? 'https://www.gdacs.org/',
      sourceName: 'GDACS',
    })];
  });
}

interface NhcFeed {
  activeStorms: Array<{
    id: string; name: string; classification: string; intensity: string; pressure: string;
    latitudeNumeric: number; longitudeNumeric: number; movementDir: number | null; movementSpeed: number | null; lastUpdate: string;
  }>;
}

const NHC_CLASSES: Record<string, string> = {
  HU: 'Hurricane', TS: 'Tropical Storm', TD: 'Tropical Depression', STS: 'Subtropical Storm',
  STD: 'Subtropical Depression', PTC: 'Post-Tropical Cyclone',
};

function saffirSimpson(kt: number): number {
  return [137, 113, 96, 83, 64].findIndex((min) => kt >= min) === -1 ? 0 : 5 - [137, 113, 96, 83, 64].findIndex((min) => kt >= min);
}

async function nhcStorms(): Promise<NaturalEvent[]> {
  const feed = await fetchJson<NhcFeed>('https://www.nhc.noaa.gov/CurrentStorms.json');
  return feed.activeStorms.map((s) => {
    const windKt = Number(s.intensity) || 0;
    const classification = NHC_CLASSES[s.classification] ?? 'Tropical Cyclone';
    return event({
      id: `nhc-${s.id}`,
      title: `${classification} ${s.name}`,
      description: `Maximum sustained wind ${windKt} kt`,
      category: 'severeStorms',
      categoryTitle: 'Tropical Cyclone',
      lat: s.latitudeNumeric,
      lon: s.longitudeNumeric,
      date: Date.parse(s.lastUpdate) || Date.now(),
      magnitude: windKt,
      magnitudeUnit: 'kt',
      sourceUrl: 'https://www.nhc.noaa.gov/',
      sourceName: 'NOAA NHC',
      stormId: s.id,
      stormName: s.name,
      stormCategory: saffirSimpson(windKt),
      classification,
      windKt,
      pressureMb: Number(s.pressure) || undefined,
      movementDir: s.movementDir ?? undefined,
      movementSpeedKt: s.movementSpeed ?? undefined,
    });
  });
}

/** Only bulletins that announce a threat. Plain information statements are left out. */
async function tsunamiBulletins(): Promise<NaturalEvent[]> {
  const feeds = await Promise.all(
    ['PAAQAtom', 'PHEBAtom'].map((f) => fetchText(`https://www.tsunami.gov/events/xml/${f}.xml`).catch(() => '')),
  );
  return feeds.flatMap((xml) => xmlBlocks(xml, 'entry').flatMap((entry) => {
    const category = entry.match(/Category:<\/strong>\s*(Warning|Advisory|Watch)/i)?.[1];
    const lat = Number(xmlText(entry, 'geo:lat'));
    const lon = Number(xmlText(entry, 'geo:long'));
    const date = Date.parse(xmlText(entry, 'updated'));
    if (!category || !Number.isFinite(lat) || !Number.isFinite(lon) || Date.now() - date > 24 * HOUR) return [];
    const place = xmlText(entry, 'title');
    return [event({
      id: `tsunami-${date}-${lat}-${lon}`,
      title: `Tsunami ${category.toLowerCase()}: ${place}`,
      description: `NOAA tsunami ${category.toLowerCase()} for ${place}`,
      category: 'floods',
      categoryTitle: 'Tsunami',
      lat, lon, date,
      magnitude: 0,
      magnitudeUnit: '',
      sourceUrl: 'https://www.tsunami.gov/',
      sourceName: 'NOAA tsunami.gov',
    })];
  }));
}

export async function naturalEvents(): Promise<{ events: NaturalEvent[] }> {
  const results = await Promise.allSettled([eonet(), gdacs(), nhcStorms(), tsunamiBulletins()]);
  const events = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (events.length === 0) throw new Error('no natural event source answered');
  return { events };
}

// ---- NWS alerts (public domain) ----

interface NwsFeed {
  features: Array<{
    id: string;
    geometry: { type: string; coordinates: [number, number][][] } | null;
    properties: { event: string; severity: string; headline: string | null; description: string | null; areaDesc: string; onset: string | null; effective: string; expires: string };
  }>;
}

export async function weatherAlerts(): Promise<{ alerts: unknown[] }> {
  const feed = await fetchJson<NwsFeed>('https://api.weather.gov/alerts/active?status=actual&severity=Extreme,Severe');
  const alerts = feed.features.flatMap((f) => {
    const ring = f.geometry?.type === 'Polygon' ? f.geometry.coordinates[0] : undefined;
    if (!ring?.length) return [];
    const p = f.properties;
    return [{
      id: f.id,
      event: p.event,
      severity: p.severity,
      headline: p.headline ?? p.event,
      description: (p.description ?? '').slice(0, 500),
      areaDesc: p.areaDesc,
      onset: p.onset ?? p.effective,
      expires: p.expires,
      coordinates: ring,
      centroid: [
        ring.reduce((s, c) => s + c[0], 0) / ring.length,
        ring.reduce((s, c) => s + c[1], 0) / ring.length,
      ],
    }];
  });
  return { alerts: alerts.slice(0, 200) };
}

// ---- NASA FIRMS active fires, public 24 h file ----

const FIRE_REGIONS: Record<string, [number, number, number, number]> = {
  // west, south, east, north. First match wins, so small areas come first.
  'Israel/Gaza': [34, 29, 36, 34],
  Syria: [35, 32, 42, 37],
  Ukraine: [22, 44, 40, 53],
  Iran: [44, 25, 63, 40],
  Taiwan: [119, 21, 123, 26],
  'North Korea': [124, 37, 131, 43],
  'Saudi Arabia': [34, 16, 56, 32],
  Turkey: [26, 36, 45, 42],
  Russia: [20, 50, 180, 82],
};
const MAX_FIRES_PER_REGION = 400;
const MAX_FIRES_ELSEWHERE = 600;

const FIRE_CONFIDENCE: Record<string, FireConfidence> = {
  h: 'FIRE_CONFIDENCE_HIGH', high: 'FIRE_CONFIDENCE_HIGH',
  n: 'FIRE_CONFIDENCE_NOMINAL', nominal: 'FIRE_CONFIDENCE_NOMINAL',
  l: 'FIRE_CONFIDENCE_LOW', low: 'FIRE_CONFIDENCE_LOW',
};

export async function fires(): Promise<{ fireDetections: FireDetection[] }> {
  const csv = await fetchText(
    'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv', 30_000,
  );
  const lines = csv.split('\n');
  const col = Object.fromEntries((lines[0] ?? '').trim().split(',').map((h, i) => [h, i]));
  const byRegion = new Map<string, FireDetection[]>();
  for (let i = 1; i < lines.length; i++) {
    const v = lines[i]!.split(',');
    const latitude = Number(v[col.latitude!]);
    const longitude = Number(v[col.longitude!]);
    if (v.length < 10 || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    const region = Object.entries(FIRE_REGIONS).find(
      ([, [w, s, e, n]]) => longitude >= w && longitude <= e && latitude >= s && latitude <= n,
    )?.[0] ?? 'Rest of world';
    const frp = Number(v[col.frp!]) || 0;
    const brightness = Number(v[col.bright_ti4!]) || 0;
    // The rest of the world is only there for scale: keep strong fires.
    if (region === 'Rest of world' && frp < 30) continue;
    const time = (v[col.acq_time!] ?? '').padStart(4, '0');
    const list = byRegion.get(region) ?? [];
    list.push({
      id: `${latitude}-${longitude}-${v[col.acq_date!]}-${time}`,
      location: { latitude, longitude },
      brightness,
      frp,
      confidence: FIRE_CONFIDENCE[(v[col.confidence!] ?? '').toLowerCase()] ?? 'FIRE_CONFIDENCE_UNSPECIFIED',
      satellite: v[col.satellite!] ?? '',
      detectedAt: Date.parse(`${v[col.acq_date!]}T${time.slice(0, 2)}:${time.slice(2)}:00Z`),
      region,
      dayNight: (v[col.daynight!] ?? '').trim(),
      possibleExplosion: frp > 80 && brightness > 380,
    });
    byRegion.set(region, list);
  }
  const fireDetections = [...byRegion].flatMap(([region, list]) =>
    list.sort((a, b) => b.frp - a.frp).slice(0, region === 'Rest of world' ? MAX_FIRES_ELSEWHERE : MAX_FIRES_PER_REGION));
  if (fireDetections.length === 0) throw new Error('FIRMS file had no rows');
  return { fireDetections };
}

// ---- NASA POWER: last 7 observed days against the 2001-2025 monthly climatology ----

const CLIMATE_ZONES: Array<[name: string, lat: number, lon: number]> = [
  ['Ukraine', 48.4, 31.2], ['Middle East', 33, 44], ['Sahel', 14, 0], ['Horn of Africa', 8, 42],
  ['South Asia', 25, 78], ['California', 36.8, -119.4], ['Amazon', -3.4, -60], ['Australia', -25, 134],
  ['Mediterranean', 38, 20], ['Taiwan Strait', 24, 120], ['Myanmar', 19.8, 96.7], ['Central Africa', 4, 22],
  ['Southern Africa', -25, 28], ['Central Asia', 42, 65], ['Caribbean', 19, -72], ['Arctic', 70, 0],
  ['Greenland', 72, -42], ['Western Antarctic Ice Sheet', -78, -100], ['Tibetan Plateau', 31, 91],
  ['Congo Basin', -1, 24], ['Coral Triangle', -5, 128], ['North Atlantic', 55, -30],
];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

type PowerResponse = { properties: { parameter: { T2M: Record<string, number>; PRECTOTCORR: Record<string, number> } } };

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

export function classifyAnomaly(tempDelta: number, precipDelta: number): Pick<ClimateAnomaly, 'severity' | 'type'> {
  const t = Math.abs(tempDelta);
  const p = Math.abs(precipDelta);
  const severity = t >= 5 || p >= 12 ? 'ANOMALY_SEVERITY_EXTREME'
    : t >= 3 || p >= 6 ? 'ANOMALY_SEVERITY_MODERATE' : 'ANOMALY_SEVERITY_NORMAL';
  if (t >= p / 3) {
    if (tempDelta > 0 && precipDelta < -3) return { severity, type: 'ANOMALY_TYPE_MIXED' };
    return { severity, type: tempDelta >= 0 ? 'ANOMALY_TYPE_WARM' : 'ANOMALY_TYPE_COLD' };
  }
  return { severity, type: precipDelta >= 0 ? 'ANOMALY_TYPE_WET' : 'ANOMALY_TYPE_DRY' };
}

async function zoneAnomaly([zone, lat, lon]: [string, number, number]): Promise<ClimateAnomaly> {
  const base = 'https://power.larc.nasa.gov/api/temporal';
  const query = `parameters=T2M,PRECTOTCORR&community=AG&longitude=${lon}&latitude=${lat}&format=JSON`;
  const [daily, normal] = await Promise.all([
    fetchJson<PowerResponse>(`${base}/daily/point?${query}&start=${ymd(new Date(Date.now() - 21 * 24 * HOUR))}&end=${ymd(new Date())}`),
    fetchJson<PowerResponse>(`${base}/climatology/point?${query}`),
  ]);
  const { T2M, PRECTOTCORR } = daily.properties.parameter;
  const days = Object.keys(T2M).filter((d) => T2M[d]! > -900 && PRECTOTCORR[d]! > -900).sort().slice(-7);
  if (days.length < 7) throw new Error(`POWER: too few days for ${zone}`);
  const month = MONTHS[Number(days[6]!.slice(4, 6)) - 1]!;
  const mean = (series: Record<string, number>) => days.reduce((s, d) => s + series[d]!, 0) / days.length;
  const tempDelta = round(mean(T2M) - normal.properties.parameter.T2M[month]!);
  const precipDelta = round(mean(PRECTOTCORR) - normal.properties.parameter.PRECTOTCORR[month]!);
  const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
  return {
    zone,
    location: { latitude: lat, longitude: lon },
    tempDelta,
    precipDelta,
    ...classifyAnomaly(tempDelta, precipDelta),
    period: `${iso(days[0]!)} to ${iso(days[6]!)}`,
  };
}

export async function climateAnomalies(): Promise<{ anomalies: ClimateAnomaly[] }> {
  const results = await Promise.allSettled(CLIMATE_ZONES.map(zoneAnomaly));
  const anomalies = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (anomalies.length < CLIMATE_ZONES.length / 2) throw new Error('NASA POWER answered for too few zones');
  return { anomalies };
}

// ---- EPA RadNet gamma dose rate (public domain) ----

const RADNET_SITES: Array<[id: string, state: string, city: string, name: string, lat: number, lon: number]> = [
  ['us-anchorage', 'AK', 'ANCHORAGE', 'Anchorage', 61.2181, -149.9003],
  ['us-san-francisco', 'CA', 'SAN FRANCISCO', 'San Francisco', 37.7749, -122.4194],
  ['us-washington-dc', 'DC', 'WASHINGTON', 'Washington, DC', 38.9072, -77.0369],
  ['us-honolulu', 'HI', 'HONOLULU', 'Honolulu', 21.3099, -157.8581],
  ['us-chicago', 'IL', 'CHICAGO', 'Chicago', 41.8781, -87.6298],
  ['us-boston', 'MA', 'BOSTON', 'Boston', 42.3601, -71.0589],
  ['us-albany', 'NY', 'ALBANY', 'Albany', 42.6526, -73.7562],
  ['us-philadelphia', 'PA', 'PHILADELPHIA', 'Philadelphia', 39.9526, -75.1652],
  ['us-houston', 'TX', 'HOUSTON', 'Houston', 29.7604, -95.3698],
  ['us-seattle', 'WA', 'SEATTLE', 'Seattle', 47.6062, -122.3321],
];

async function radnetSite([id, state, city, name, lat, lon]: (typeof RADNET_SITES)[number]): Promise<RadiationObservation> {
  const year = new Date().getUTCFullYear();
  const url = (y: number) => `https://radnet.epa.gov/cdx-radnet-rest/api/rest/csv/${y}/fixed/${state}/${encodeURIComponent(city)}`;
  const read = async (y: number) => csvRecords(await fetchText(url(y), 25_000)).flatMap((r) => {
    const t = r['SAMPLE COLLECTION TIME']?.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
    const value = Number(r['DOSE EQUIVALENT RATE (nSv/h)']);
    if (!t || !r['DOSE EQUIVALENT RATE (nSv/h)'] || !Number.isFinite(value) || r.STATUS !== 'APPROVED') return [];
    return [{ at: Date.UTC(+t[3]!, +t[1]! - 1, +t[2]!, +t[4]!, +t[5]!), value }];
  });
  let rows = await read(year).catch(() => []);
  if (rows.length < 48) rows = [...(await read(year - 1)), ...rows];
  rows.sort((a, b) => a.at - b.at);
  const latest = rows[rows.length - 1];
  const baseline = rows.slice(-169, -1).map((r) => r.value);
  if (!latest || baseline.length < 48) throw new Error(`RadNet: too few samples for ${name}`);
  const mean = baseline.reduce((s, v) => s + v, 0) / baseline.length;
  const sd = Math.sqrt(baseline.reduce((s, v) => s + (v - mean) ** 2, 0) / (baseline.length - 1));
  const delta = latest.value - mean;
  const zScore = sd > 0 ? delta / sd : 0;
  const age = Date.now() - latest.at;
  // Dose rates swing by a few nSv/h with rain, so a z-score alone is not enough.
  const severity = delta >= 15 || (zScore >= 4 && delta >= 8) ? 'RADIATION_SEVERITY_SPIKE'
    : delta >= 8 ? 'RADIATION_SEVERITY_ELEVATED' : 'RADIATION_SEVERITY_NORMAL';
  return {
    id: `epa-${id}`,
    source: 'RADIATION_SOURCE_EPA_RADNET',
    locationName: name,
    country: 'United States',
    location: { latitude: lat, longitude: lon },
    value: round(latest.value),
    unit: 'nSv/h',
    observedAt: latest.at,
    freshness: age <= 12 * HOUR ? 'RADIATION_FRESHNESS_LIVE' : age <= 14 * 24 * HOUR ? 'RADIATION_FRESHNESS_RECENT' : 'RADIATION_FRESHNESS_HISTORICAL',
    baselineValue: round(mean),
    delta: round(delta),
    zScore: round(zScore, 2),
    severity,
    contributingSources: ['RADIATION_SOURCE_EPA_RADNET'],
    confidence: 'RADIATION_CONFIDENCE_MEDIUM',
    corroborated: false,
    conflictingSources: false,
    convertedFromCpm: false,
    sourceCount: 1,
  };
}

export async function radiation(): Promise<ListRadiationObservationsResponse> {
  const results = await Promise.allSettled(RADNET_SITES.map(radnetSite));
  const observations = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])).sort((a, b) => b.zScore - a.zScore);
  if (observations.length === 0) throw new Error('RadNet returned no usable station');
  const count = (s: string) => observations.filter((o) => o.severity === s).length;
  const elevatedCount = count('RADIATION_SEVERITY_ELEVATED');
  const spikeCount = count('RADIATION_SEVERITY_SPIKE');
  return {
    observations,
    fetchedAt: Date.now(),
    epaCount: observations.length,
    safecastCount: 0,
    anomalyCount: elevatedCount + spikeCount,
    elevatedCount,
    spikeCount,
    corroboratedCount: 0,
    lowConfidenceCount: 0,
    conflictingCount: 0,
    convertedFromCpmCount: 0,
  };
}

// ---- WHO Disease Outbreak News: title, date and link only ----

interface DonFeed { value: Array<{ Title: string; UrlName: string; PublicationDateAndTime: string }> }

export async function diseaseOutbreaks(): Promise<{ outbreaks: DiseaseOutbreakItem[]; fetchedAt: number; alertLevelMethodologyVersion: string }> {
  const feed = await fetchJson<DonFeed>(
    'https://www.who.int/api/news/diseaseoutbreaknews?$top=40&$orderby=PublicationDateAndTime%20desc&$select=Title,UrlName,PublicationDateAndTime',
  );
  const outbreaks = feed.value.flatMap((item) => {
    const publishedAt = Date.parse(item.PublicationDateAndTime);
    if (!item.Title || !Number.isFinite(publishedAt)) return [];
    const parts = item.Title.split(/\s*[–—]\s*|\s+-\s+/);
    const location = parts.length > 1 ? parts[parts.length - 1]!.trim() : '';
    const code = countryCode(location || item.Title);
    const center = code ? countryCenter(code) : null;
    return [{
      id: `who-${item.UrlName}`,
      disease: (parts.length > 1 ? parts.slice(0, -1).join(' - ') : item.Title).trim(),
      location: location || 'Multiple countries',
      countryCode: code,
      // WHO assigns no level to its notices. Recent notices are shown one step higher.
      alertLevel: Date.now() - publishedAt < 30 * 24 * HOUR ? 'warning' : 'watch',
      summary: '',
      sourceUrl: `https://www.who.int/emergencies/disease-outbreak-news/item/${item.UrlName}`,
      publishedAt,
      sourceName: 'WHO',
      lat: center?.lat ?? 0,
      lng: center?.lon ?? 0,
      cases: 0,
    }];
  });
  if (outbreaks.length === 0) throw new Error('WHO returned no notices');
  return { outbreaks, fetchedAt: Date.now(), alertLevelMethodologyVersion: 'orb-1' };
}
