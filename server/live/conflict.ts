/** Armed conflict, unrest, military aircraft, shipping, sanctions, travel advisories, airports and satellites. */
import type { UcdpViolenceEvent, UcdpViolenceType } from '../../src/generated/server/worldmonitor/conflict/v1/service_server';
import type { UnrestEvent, UnrestEventType } from '../../src/generated/server/worldmonitor/unrest/v1/service_server';
import type {
  GetTheaterPostureResponse, MilitaryAircraftType, MilitaryFlight, MilitaryOperator,
} from '../../src/generated/server/worldmonitor/military/v1/service_server';
import type { GetVesselSnapshotResponse } from '../../src/generated/server/worldmonitor/maritime/v1/service_server';
import type {
  ListSanctionsPressureResponse, SanctionsEntityType,
} from '../../src/generated/server/worldmonitor/sanctions/v1/service_server';
import type { AirportDelayAlert } from '../../src/generated/server/worldmonitor/aviation/v1/service_server';
import type { Satellite } from '../../src/generated/server/worldmonitor/intelligence/v1/service_server';
import { MONITORED_AIRPORTS } from '../../src/config/airports';
import { countryCode } from './countries';
import { csvRecords, fetchJson, fetchOk, fetchText, parseCsv, round, withRetry, xmlBlocks, xmlText } from './http';
import { POSTURE_THEATERS } from './theaters';

// ---- UCDP candidate events (CC BY 4.0), monthly CSV releases ----

const VIOLENCE: Record<string, UcdpViolenceType> = {
  1: 'UCDP_VIOLENCE_TYPE_STATE_BASED', 2: 'UCDP_VIOLENCE_TYPE_NON_STATE', 3: 'UCDP_VIOLENCE_TYPE_ONE_SIDED',
};

export async function ucdpEvents(): Promise<{ events: UcdpViolenceEvent[] }> {
  const files: string[] = [];
  const cursor = new Date();
  // Releases follow the month they cover by about three weeks. Take the newest two.
  for (let back = 1; back <= 5 && files.length < 2; back++) {
    const d = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() - back, 1));
    const release = `${String(d.getUTCFullYear()).slice(2)}_0_${d.getUTCMonth() + 1}`;
    const text = await fetchText(`https://ucdp.uu.se/downloads/candidateged/GEDEvent_v${release}.csv`, 30_000).catch(() => '');
    if (text.startsWith('id,') || text.startsWith('\uFEFFid,')) files.push(text);
  }
  const seen = new Set<string>();
  const events = files.flatMap(csvRecords).flatMap((r) => {
    const latitude = Number(r.latitude);
    const longitude = Number(r.longitude);
    if (!r.id || seen.has(r.id) || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    seen.add(r.id);
    const time = (value: string | undefined) => Date.parse(`${(value ?? '').slice(0, 10)}T00:00:00Z`);
    return [{
      id: r.id,
      dateStart: time(r.date_start),
      dateEnd: time(r.date_end),
      location: { latitude, longitude },
      country: r.country ?? '',
      sideA: r.side_a ?? '',
      sideB: r.side_b ?? '',
      deathsBest: Number(r.best) || 0,
      deathsLow: Number(r.low) || 0,
      deathsHigh: Number(r.high) || 0,
      violenceType: VIOLENCE[r.type_of_violence ?? ''] ?? 'UCDP_VIOLENCE_TYPE_UNSPECIFIED',
      sourceOriginal: (r.source_office ?? '').slice(0, 120),
    }];
  });
  if (events.length === 0) throw new Error('no UCDP candidate file found');
  events.sort((a, b) => b.dateStart - a.dateStart);
  return { events: events.slice(0, 2000) };
}

// ---- GDELT 2.0 event files: protest events of the last hours ----

const GDELT_FILES = 12; // 15 minutes each
const PROTEST_TYPES: Record<string, UnrestEventType> = {
  141: 'UNREST_EVENT_TYPE_DEMONSTRATION', 142: 'UNREST_EVENT_TYPE_PROTEST', 143: 'UNREST_EVENT_TYPE_STRIKE',
  144: 'UNREST_EVENT_TYPE_CIVIL_UNREST', 145: 'UNREST_EVENT_TYPE_RIOT',
};
const TYPE_LABEL: Record<string, string> = {
  UNREST_EVENT_TYPE_DEMONSTRATION: 'Demonstration', UNREST_EVENT_TYPE_PROTEST: 'Protest', UNREST_EVENT_TYPE_STRIKE: 'Strike',
  UNREST_EVENT_TYPE_CIVIL_UNREST: 'Blockade', UNREST_EVENT_TYPE_RIOT: 'Riot',
};

/** Text of the first file in a ZIP archive that uses deflate. */
export async function unzipFirst(buffer: ArrayBuffer): Promise<string> {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x04034b50) throw new Error('not a ZIP file');
  const start = 30 + view.getUint16(26, true) + view.getUint16(28, true);
  const size = view.getUint32(18, true);
  const data = buffer.slice(start, size ? start + size : undefined);
  if (view.getUint16(8, true) === 0) return new TextDecoder().decode(data);
  return new Response(new Response(data).body!.pipeThrough(new DecompressionStream('deflate-raw'))).text();
}

export async function unrestEvents(): Promise<{ events: UnrestEvent[] }> {
  const index = await fetchText('http://data.gdeltproject.org/gdeltv2/lastupdate.txt');
  const last = index.match(/(\d{14})\.export\.CSV\.zip/)?.[1];
  if (!last) throw new Error('GDELT index has no event file');
  const base = Date.UTC(+last.slice(0, 4), +last.slice(4, 6) - 1, +last.slice(6, 8), +last.slice(8, 10), +last.slice(10, 12));
  const files = await Promise.allSettled(Array.from({ length: GDELT_FILES }, async (_, i) => {
    const stamp = new Date(base - i * 15 * 60_000).toISOString().replace(/\D/g, '').slice(0, 14);
    const response = await fetchOk(`http://data.gdeltproject.org/gdeltv2/${stamp}.export.CSV.zip`, '*/*');
    return unzipFirst(await response.arrayBuffer());
  }));

  const groups = new Map<string, { event: UnrestEvent; mentions: number }>();
  for (const file of files) {
    if (file.status !== 'fulfilled') continue;
    for (const line of file.value.split('\n')) {
      const c = line.split('\t');
      // 28 root code, 25 is-root-event, 51 location precision (3 and 4 are cities).
      if (c[28] !== '14' || c[25] !== '1' || (c[51] !== '3' && c[51] !== '4')) continue;
      const latitude = Number(c[56]);
      const longitude = Number(c[57]);
      const sourceUrl = (c[60] ?? '').trim();
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !/^https?:/.test(sourceUrl)) continue;
      const mentions = Number(c[31]) || 1;
      const eventType = PROTEST_TYPES[c[27] ?? ''] ?? 'UNREST_EVENT_TYPE_PROTEST';
      const key = `${latitude.toFixed(1)}:${longitude.toFixed(1)}:${eventType}`;
      const existing = groups.get(key);
      if (existing) {
        existing.mentions += mentions;
        if (existing.event.sourceUrls.length < 5 && !existing.event.sourceUrls.includes(sourceUrl)) existing.event.sourceUrls.push(sourceUrl);
        continue;
      }
      const place = (c[52] ?? '').split(',').map((p) => p.trim());
      const country = place[place.length - 1] ?? '';
      const added = c[59] ?? '';
      groups.set(key, {
        mentions,
        event: {
          id: `gdelt-${c[0]}`,
          title: `${TYPE_LABEL[eventType]} reported in ${place[0] || country}`,
          summary: '',
          eventType,
          city: place[0] ?? '',
          country,
          region: place.length > 2 ? place[1]! : '',
          location: { latitude, longitude },
          occurredAt: Date.UTC(+added.slice(0, 4), +added.slice(4, 6) - 1, +added.slice(6, 8), +added.slice(8, 10), +added.slice(10, 12)),
          severity: 'SEVERITY_LEVEL_LOW',
          fatalities: 0,
          sources: ['GDELT'],
          sourceType: 'UNREST_SOURCE_TYPE_GDELT',
          tags: [],
          actors: [c[6], c[16]].filter((a): a is string => Boolean(a)),
          confidence: 'CONFIDENCE_LEVEL_LOW',
          sourceUrls: [sourceUrl],
        },
      });
    }
  }
  const events = [...groups.values()].sort((a, b) => b.mentions - a.mentions).slice(0, 250).map(({ event, mentions }) => ({
    ...event,
    summary: `${mentions} press mentions in the last ${GDELT_FILES / 4} hours`,
    severity: event.eventType === 'UNREST_EVENT_TYPE_RIOT' ? 'SEVERITY_LEVEL_HIGH' as const
      : mentions >= 20 ? 'SEVERITY_LEVEL_MEDIUM' as const : 'SEVERITY_LEVEL_LOW' as const,
    confidence: event.sourceUrls.length >= 3 ? 'CONFIDENCE_LEVEL_HIGH' as const
      : event.sourceUrls.length === 2 ? 'CONFIDENCE_LEVEL_MEDIUM' as const : 'CONFIDENCE_LEVEL_LOW' as const,
  }));
  if (events.length === 0) throw new Error('GDELT files had no protest events');
  return { events };
}

// ---- adsb.lol military aircraft (ODbL 1.0) ----

interface AdsbAircraft {
  hex: string; flight?: string; r?: string; t?: string; desc?: string; ownOp?: string;
  alt_baro?: number | 'ground'; gs?: number; track?: number; baro_rate?: number; squawk?: string;
  lat?: number; lon?: number; seen?: number;
}

/** ICAO type designators, longest first within a class. */
const TYPE_CLASSES: Array<[RegExp, MilitaryAircraftType]> = [
  [/^(K35|KC|K46|A332|MRTT|IL78|VC10)/, 'MILITARY_AIRCRAFT_TYPE_TANKER'],
  [/^(E3|E2$|E6$|E7|E737|A50|GLEX|E8)/, 'MILITARY_AIRCRAFT_TYPE_AWACS'],
  [/^(P3|P8|R135|RC|U2|EP3|ATLA|B350|BE20|C12|MC12)/, 'MILITARY_AIRCRAFT_TYPE_RECONNAISSANCE'],
  [/^(Q4|Q9|Q1|RQ|MQ|TB2|HRON|Q25)/, 'MILITARY_AIRCRAFT_TYPE_DRONE'],
  [/^(B52|B1$|B2$|B21|T95|T160|T22M)/, 'MILITARY_AIRCRAFT_TYPE_BOMBER'],
  [/^(F1[4568]|F22|F35|F4$|F5$|EUFI|RFAL|MIR|M2000|GR|SU|MG|A10|TOR|J10|J20|HAWK|T38|T7)/, 'MILITARY_AIRCRAFT_TYPE_FIGHTER'],
  [/^(H60|H64|H47|H53|H1$|UH|CH|AH|EC|AS|A139|A149|A169|NH90|EH10|LYNX|H145|H135|H160|H6|B06|MI|V22|TIGR|R44|GAZL|PUMA)/, 'MILITARY_AIRCRAFT_TYPE_HELICOPTER'],
  [/^(C17|C5|C30|C130|A400|C2|C27|C160|AN|IL76|C295|CN35|C40|B737|B738|B742|B752|C37|C560|GLF|LJ|A124|C208|D228)/, 'MILITARY_AIRCRAFT_TYPE_TRANSPORT'],
];

/** ICAO 24-bit address blocks used to name the operating country. */
const HEX_COUNTRIES: Array<[number, number, string, MilitaryOperator]> = [
  [0xadf7c8, 0xafffff, 'United States', 'MILITARY_OPERATOR_USAF'],
  [0x43c000, 0x43cfff, 'United Kingdom', 'MILITARY_OPERATOR_RAF'],
  [0x3a8000, 0x3affff, 'France', 'MILITARY_OPERATOR_FAF'],
  [0x3b0000, 0x3b7fff, 'France', 'MILITARY_OPERATOR_FAF'],
  [0x3e8000, 0x3fbfff, 'Germany', 'MILITARY_OPERATOR_GAF'],
  [0x33ff00, 0x33ffff, 'Italy', 'MILITARY_OPERATOR_OTHER'],
  [0x350000, 0x37ffff, 'Spain', 'MILITARY_OPERATOR_OTHER'],
  [0x480000, 0x487fff, 'Netherlands', 'MILITARY_OPERATOR_OTHER'],
  [0x44f000, 0x44ffff, 'Belgium', 'MILITARY_OPERATOR_OTHER'],
  [0x48d800, 0x48d87f, 'Poland', 'MILITARY_OPERATOR_OTHER'],
  [0x4b8200, 0x4b82ff, 'Turkey', 'MILITARY_OPERATOR_OTHER'],
  [0x4d0000, 0x4d03ff, 'NATO', 'MILITARY_OPERATOR_NATO'],
  [0x738a00, 0x738aff, 'Israel', 'MILITARY_OPERATOR_IAF'],
  [0x7cf800, 0x7cfaff, 'Australia', 'MILITARY_OPERATOR_OTHER'],
  [0xc20000, 0xc3ffff, 'Canada', 'MILITARY_OPERATOR_OTHER'],
  [0x710000, 0x717fff, 'Saudi Arabia', 'MILITARY_OPERATOR_OTHER'],
  [0x800000, 0x83ffff, 'India', 'MILITARY_OPERATOR_OTHER'],
  [0x840000, 0x87ffff, 'Japan', 'MILITARY_OPERATOR_OTHER'],
  [0x718000, 0x71ffff, 'South Korea', 'MILITARY_OPERATOR_OTHER'],
];

export function classifyAircraft(type: string | undefined): MilitaryAircraftType {
  const t = (type ?? '').toUpperCase();
  return TYPE_CLASSES.find(([re]) => re.test(t))?.[1] ?? 'MILITARY_AIRCRAFT_TYPE_UNKNOWN';
}

export async function militaryFlights(): Promise<{ flights: MilitaryFlight[] }> {
  const feed = await fetchJson<{ ac: AdsbAircraft[]; now: number }>('https://api.adsb.lol/v2/mil');
  const now = Date.now();
  const flights = feed.ac.flatMap((a) => {
    if (a.lat == null || a.lon == null || a.alt_baro === 'ground') return [];
    const hexCode = a.hex.replace('~', '').toUpperCase();
    const address = parseInt(hexCode, 16);
    const owner = HEX_COUNTRIES.find(([from, to]) => address >= from && address <= to);
    const lastSeenAt = now - Math.round((a.seen ?? 0) * 1000);
    return [{
      id: hexCode,
      callsign: (a.flight ?? '').trim(),
      hexCode,
      registration: a.r ?? '',
      aircraftType: classifyAircraft(a.t),
      aircraftModel: a.desc ?? a.t ?? '',
      operator: owner?.[3] ?? 'MILITARY_OPERATOR_OTHER',
      operatorCountry: owner?.[2] ?? '',
      location: { latitude: a.lat, longitude: a.lon },
      altitude: a.alt_baro ?? 0,
      heading: a.track ?? 0,
      speed: a.gs ?? 0,
      verticalRate: a.baro_rate ?? 0,
      onGround: false,
      squawk: a.squawk ?? '',
      origin: '',
      destination: '',
      lastSeenAt,
      firstSeenAt: lastSeenAt,
      confidence: 'MILITARY_CONFIDENCE_HIGH' as const,
      isInteresting: false,
      note: '',
    }];
  });
  if (flights.length === 0) throw new Error('adsb.lol returned no aircraft');
  return { flights };
}

export function theaterPosture(flights: MilitaryFlight[], assessedAt = Date.now()): GetTheaterPostureResponse {
  return {
    theaters: POSTURE_THEATERS.map(({ id, bounds, thresholds, strikeIndicators }) => {
      const inside = flights.filter(({ location: l }) =>
        l && l.latitude >= bounds.south && l.latitude <= bounds.north && l.longitude >= bounds.west && l.longitude <= bounds.east);
      const count = (type: MilitaryAircraftType) => inside.filter((f) => f.aircraftType === type).length;
      const strikeCapable = count('MILITARY_AIRCRAFT_TYPE_TANKER') >= strikeIndicators.minTankers
        && count('MILITARY_AIRCRAFT_TYPE_AWACS') >= strikeIndicators.minAwacs
        && count('MILITARY_AIRCRAFT_TYPE_FIGHTER') >= strikeIndicators.minFighters;
      return {
        theater: id,
        postureLevel: inside.length >= thresholds.critical ? 'critical' : inside.length >= thresholds.elevated ? 'elevated' : 'normal',
        activeFlights: inside.length,
        trackedVessels: 0,
        activeOperations: strikeCapable ? ['strike_capable'] : [],
        assessedAt,
      };
    }),
  };
}

// ---- Digitraffic AIS (Fintraffic, CC BY 4.0): Baltic Sea ----

interface DigitrafficLocations {
  features: Array<{ mmsi: number; geometry: { coordinates: [number, number] }; properties: { sog: number; navStat: number; timestampExternal: number } }>;
}

export async function vesselSnapshot(): Promise<GetVesselSnapshotResponse> {
  const now = Date.now();
  const feed = await fetchJson<DigitrafficLocations>(`https://meri.digitraffic.fi/api/ais/v1/locations?from=${now - 30 * 60_000}`);
  const cells = new Map<string, { lat: number; lon: number; vessels: number; moving: number }>();
  for (const { geometry, properties } of feed.features) {
    const [lon, lat] = geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85) continue;
    const cellLat = Math.floor(lat * 2) / 2 + 0.25;
    const cellLon = Math.floor(lon) + 0.5;
    const key = `${cellLat}:${cellLon}`;
    const cell = cells.get(key) ?? { lat: cellLat, lon: cellLon, vessels: 0, moving: 0 };
    cell.vessels++;
    if (properties.sog > 0.5 && properties.sog < 60) cell.moving++;
    cells.set(key, cell);
  }
  const busiest = [...cells.values()].filter((c) => c.vessels >= 3).sort((a, b) => b.vessels - a.vessels).slice(0, 80);
  if (busiest.length === 0) throw new Error('Digitraffic returned no positions');
  const max = busiest[0]!.vessels;
  return {
    snapshot: {
      snapshotAt: now,
      densityZones: busiest.map((c) => ({
        id: `fi-${c.lat}-${c.lon}`,
        name: `Baltic Sea ${c.lat.toFixed(2)}N ${c.lon.toFixed(1)}E`,
        location: { latitude: c.lat, longitude: c.lon },
        intensity: round(c.vessels / max, 2),
        deltaPct: 0,
        shipsPerDay: c.vessels,
        note: `${c.vessels} vessels heard in 30 minutes, ${c.moving} under way. Source: Fintraffic / digitraffic.fi, CC BY 4.0`,
      })),
      disruptions: [],
      sequence: Math.floor(now / 1000),
      status: { connected: true, vessels: feed.features.length, messages: feed.features.length },
      candidateReports: [],
      tankerReports: [],
    },
  };
}

// ---- OFAC SDN list (US Treasury, public domain) ----

const SDN_TYPES: Record<string, SanctionsEntityType> = {
  individual: 'SANCTIONS_ENTITY_TYPE_INDIVIDUAL', vessel: 'SANCTIONS_ENTITY_TYPE_VESSEL', aircraft: 'SANCTIONS_ENTITY_TYPE_AIRCRAFT',
};
const OFAC = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports';
const blank = (v: string | undefined) => (!v || v.trim() === '-0-' ? '' : v.trim());

export async function sanctionsPressure(): Promise<ListSanctionsPressureResponse> {
  const [sdnResponse, addresses] = await Promise.all([
    withRetry(() => fetchOk(`${OFAC}/SDN.CSV`, 'text/csv', 20_000)),
    withRetry(() => fetchText(`${OFAC}/ADD.CSV`, 20_000)),
  ]);
  const published = Date.parse(sdnResponse.headers.get('last-modified') ?? '') || Date.now();
  // ADD.CSV: entity number, address number, street, city, country.
  const codeCache = new Map<string, string>();
  const entityCountries = new Map<string, Map<string, string>>();
  for (const row of parseCsv(addresses)) {
    const name = blank(row[4]);
    if (!row[0] || !name) continue;
    if (!codeCache.has(name)) codeCache.set(name, countryCode(name));
    const code = codeCache.get(name)!;
    if (!code) continue;
    const list = entityCountries.get(row[0]) ?? new Map<string, string>();
    list.set(code, name);
    entityCountries.set(row[0], list);
  }

  const countries = new Map<string, { countryCode: string; countryName: string; entryCount: number; newEntryCount: number; vesselCount: number; aircraftCount: number }>();
  const programs = new Map<string, number>();
  const all = parseCsv(await sdnResponse.text()).flatMap((row) => {
    const id = row[0]?.trim() ?? '';
    if (!/^\d+$/.test(id)) return [];
    const entityType = SDN_TYPES[blank(row[2])] ?? 'SANCTIONS_ENTITY_TYPE_ENTITY';
    const tags = blank(row[3]).split(/\]\s*\[|;/).map((p) => p.replace(/[[\]]/g, '').trim()).filter(Boolean);
    const where = entityCountries.get(id) ?? new Map<string, string>();
    for (const tag of tags) programs.set(tag, (programs.get(tag) ?? 0) + 1);
    for (const [code, name] of where) {
      const c = countries.get(code) ?? { countryCode: code, countryName: name, entryCount: 0, newEntryCount: 0, vesselCount: 0, aircraftCount: 0 };
      c.entryCount++;
      if (entityType === 'SANCTIONS_ENTITY_TYPE_VESSEL') c.vesselCount++;
      if (entityType === 'SANCTIONS_ENTITY_TYPE_AIRCRAFT') c.aircraftCount++;
      countries.set(code, c);
    }
    return [{ id, name: blank(row[1]), entityType, tags, where, note: blank(row[11]) }];
  });
  if (all.length < 1000) throw new Error('OFAC list is shorter than expected');
  const count = (type: SanctionsEntityType) => all.filter((e) => e.entityType === type).length;
  return {
    // Entity numbers only grow, so the highest numbers are the latest designations.
    entries: [...all].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 60).map((e) => ({
      id: e.id,
      name: e.name,
      entityType: e.entityType,
      countryCodes: [...e.where.keys()],
      countryNames: [...e.where.values()],
      programs: e.tags,
      sourceLists: ['SDN'],
      effectiveAt: '0',
      isNew: false,
      note: e.note.slice(0, 240),
    })),
    countries: [...countries.values()].sort((a, b) => b.entryCount - a.entryCount).slice(0, 60),
    programs: [...programs].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([program, entryCount]) => ({ program, entryCount, newEntryCount: 0 })),
    fetchedAt: String(Date.now()),
    datasetDate: String(published),
    totalCount: all.length,
    sdnCount: all.length,
    consolidatedCount: 0,
    newEntryCount: 0,
    vesselCount: count('SANCTIONS_ENTITY_TYPE_VESSEL'),
    aircraftCount: count('SANCTIONS_ENTITY_TYPE_AIRCRAFT'),
  };
}

// ---- US State Department travel advisories ----

const ADVISORY_LEVELS: Record<string, string> = { 1: 'normal', 2: 'caution', 3: 'reconsider', 4: 'do-not-travel' };

export async function securityAdvisories(): Promise<{ advisories: unknown[]; byCountry: Record<string, string> }> {
  const feed = await fetchJson<Array<{ Title: string; Link: string; Updated: string }>>('https://cadataapi.state.gov/api/TravelAdvisories');
  const byCountry: Record<string, string> = {};
  const advisories = feed.flatMap((item) => {
    const match = item.Title.match(/^(.*?)\s*[-–]\s*Level\s+([1-4])/i);
    if (!match) return [];
    const level = ADVISORY_LEVELS[match[2]!]!;
    const country = countryCode(match[1]!);
    if (country) byCountry[country] = level;
    return [{ title: item.Title.trim(), link: item.Link, pubDate: new Date(item.Updated).toISOString(), source: 'US State Dept', sourceCountry: 'US', level, country }];
  });
  if (advisories.length === 0) throw new Error('State Department returned no advisories');
  advisories.sort((a, b) => b.pubDate.localeCompare(a.pubDate));
  return { advisories, byCountry };
}

// ---- FAA National Airspace System status ----

const minutes = (text: string) => (Number(text.match(/(\d+)\s*hour/)?.[1] ?? 0) * 60) + Number(text.match(/(\d+)\s*min/)?.[1] ?? 0);

export async function faaDelays(): Promise<{ alerts: AirportDelayAlert[] }> {
  const xml = await fetchText('https://nasstatus.faa.gov/api/airport-status-information');
  if (!xml.includes('<AIRPORT_STATUS_INFORMATION>')) throw new Error('unexpected FAA response');
  const alerts: AirportDelayAlert[] = [];
  const add = (block: string, delayType: AirportDelayAlert['delayType'], avgDelayMinutes: number, severity: AirportDelayAlert['severity']) => {
    const airport = MONITORED_AIRPORTS.find((a) => a.iata === xmlText(block, 'ARPT'));
    if (!airport || alerts.some((a) => a.iata === airport.iata)) return;
    alerts.push({
      id: `faa-${airport.iata}-${delayType}`,
      iata: airport.iata, icao: airport.icao, name: airport.name, city: airport.city, country: airport.country,
      location: { latitude: airport.lat, longitude: airport.lon },
      region: 'AIRPORT_REGION_AMERICAS',
      delayType, severity, avgDelayMinutes,
      delayedFlightsPct: 0, cancelledFlights: 0, totalFlights: 0,
      reason: xmlText(block, 'Reason'),
      source: 'FLIGHT_DELAY_SOURCE_FAA',
      updatedAt: Date.now(),
    });
  };
  const bySize = (m: number): AirportDelayAlert['severity'] =>
    m >= 60 ? 'FLIGHT_DELAY_SEVERITY_SEVERE' : m >= 45 ? 'FLIGHT_DELAY_SEVERITY_MAJOR' : m >= 30 ? 'FLIGHT_DELAY_SEVERITY_MODERATE' : 'FLIGHT_DELAY_SEVERITY_MINOR';
  // Closure notices for a single operator or aircraft class are not airport closures.
  for (const b of xmlBlocks(xml, 'Airport')) {
    if (!/CLSD TO|NON SKED|EXC /.test(xmlText(b, 'Reason'))) add(b, 'FLIGHT_DELAY_TYPE_CLOSURE', 0, 'FLIGHT_DELAY_SEVERITY_SEVERE');
  }
  for (const b of xmlBlocks(xml, 'Program')) add(b, 'FLIGHT_DELAY_TYPE_GROUND_STOP', 60, 'FLIGHT_DELAY_SEVERITY_SEVERE');
  for (const b of xmlBlocks(xml, 'Ground_Delay')) { const m = minutes(xmlText(b, 'Avg')); add(b, 'FLIGHT_DELAY_TYPE_GROUND_DELAY', m, bySize(m)); }
  for (const b of xmlBlocks(xml, 'Delay')) {
    const m = minutes(xmlText(b, 'Max'));
    add(b, /Type="Arrival"/.test(b) ? 'FLIGHT_DELAY_TYPE_ARRIVAL_DELAY' : 'FLIGHT_DELAY_TYPE_DEPARTURE_DELAY', m, bySize(m));
  }
  return { alerts };
}

// ---- CelesTrak military satellites ----

function satelliteOwner(name: string): string {
  if (/^(COSMOS|KOSMOS|GLONASS|MOLNIYA|MERIDIAN)/i.test(name)) return 'RU';
  if (/^(YAOGAN|BEIDOU|SHIYAN|GAOFEN|TIANHUI|LUDI)/i.test(name)) return 'CN';
  if (/USA|NAVSTAR|MUOS|WGS|DMSP|SBIRS|AEHF|MILSTAR|FLTSATCOM|UFO|NOSS|GSSAP|SDS/i.test(name)) return 'US';
  return '';
}

export async function satellites(): Promise<{ satellites: Satellite[] }> {
  const text = await fetchText('https://celestrak.org/NORAD/elements/gp.php?GROUP=military&FORMAT=tle');
  const lines = text.split('\n').map((l) => l.trimEnd());
  const list: Satellite[] = [];
  for (let i = 0; i + 2 < lines.length; i += 3) {
    const [name, line1, line2] = [lines[i]!.trim(), lines[i + 1]!, lines[i + 2]!];
    if (!line1.startsWith('1 ') || !line2.startsWith('2 ')) throw new Error('unexpected CelesTrak response');
    const revsPerDay = Number(line2.slice(52, 63));
    const semiMajorKm = Math.cbrt(398600.4418 / ((revsPerDay * 2 * Math.PI) / 86400) ** 2);
    list.push({
      id: line1.slice(2, 7).trim(),
      name,
      country: satelliteOwner(name),
      type: 'military',
      alt: Math.round(semiMajorKm - 6378),
      velocity: round(Math.sqrt(398600.4418 / semiMajorKm), 2),
      inclination: Number(line2.slice(8, 16)),
      line1,
      line2,
    });
  }
  if (list.length === 0) throw new Error('CelesTrak returned no satellites');
  return { satellites: list };
}
