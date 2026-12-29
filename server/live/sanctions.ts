/** US Treasury OFAC sanctions list (SDN, public domain). */
import type { ListSanctionsPressureResponse, SanctionsEntityType } from '../../src/generated/server/worldmonitor/sanctions/v1/service_server';
import { countryCode } from './countries';
import { fetchJson, fetchOk, fetchText, parseCsv, withRetry } from './http';

/** Written once a day by .github/workflows/sanctions.yml to the data branch. */
const SNAPSHOT = 'https://raw.githubusercontent.com/parallax-ai-llc/orb/data/sanctions.json';

export async function sanctionsPressure(): Promise<ListSanctionsPressureResponse> {
  const data = await withRetry(() => fetchJson<ListSanctionsPressureResponse>(SNAPSHOT));
  if (!data.totalCount) throw new Error('sanctions snapshot is empty');
  return data;
}

const SDN_TYPES: Record<string, SanctionsEntityType> = {
  individual: 'SANCTIONS_ENTITY_TYPE_INDIVIDUAL', vessel: 'SANCTIONS_ENTITY_TYPE_VESSEL', aircraft: 'SANCTIONS_ENTITY_TYPE_AIRCRAFT',
};
const OFAC = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports';
const blank = (v: string | undefined) => (!v || v.trim() === '-0-' ? '' : v.trim());

/** Reads the full list from OFAC. Runs in GitHub Actions, because OFAC does not answer Cloudflare. */
export async function buildSanctionsPressure(): Promise<ListSanctionsPressureResponse> {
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
