/**
 * RPC: listTechEvents
 *
 * Aggregates tech events from three sources:
 * - Techmeme ICS calendar
 * - dev.events RSS feed
 * - Curated major conferences
 *
 * Supports filtering by type, mappability, time range, and limit.
 * Includes geocoding via 500-city coordinate lookup.
 * Returns graceful error response on failure.
 */

import type {
  ServerContext,
  ListTechEventsRequest,
  ListTechEventsResponse,
  TechEvent,
  TechEventCoords,
} from '../../../../src/generated/server/worldmonitor/research/v1/service_server';
import { CITY_COORDS } from '../../../data/city-coords';
import { CHROME_UA, clampInt } from '../../../_shared/constants';
import { cachedFetchJson } from '../../../_shared/cache';

const EVENTS_CACHE_KEY = 'research:tech-events:v3';
const EVENTS_CACHE_TTL = 21600; // 6 hr — weekly event data

// ---------- Constants ----------

const ICS_URL = 'https://www.techmeme.com/newsy_events.ics';
const DEV_EVENTS_RSS = 'https://dev.events/rss.xml';
const FETCH_TIMEOUT_MS = 8000;

async function fetchSource(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': CHROME_UA },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (resp.ok) {
      const text = await resp.text();
      if (text.length > 100) return text;
      console.warn(`[tech-events] Direct fetch ${url} returned short response (${text.length} chars)`);
    } else {
      console.warn(`[tech-events] Direct fetch ${url}: HTTP ${resp.status}`);
    }
  } catch (e) {
    console.warn(`[tech-events] Direct fetch ${url} failed: ${(e as Error).message}`);
  }

  return null;
}



// ---------- Geocoding ----------

function normalizeLocation(location: string | null): (TechEventCoords) | null {
  if (!location) return null;

  // Clean up the location string
  let normalized = location.toLowerCase().trim();

  // Remove common suffixes/prefixes
  normalized = normalized.replace(/^hybrid:\s*/i, '');
  normalized = normalized.replace(/,\s*(usa|us|uk|canada)$/i, '');

  // Direct lookup
  if (CITY_COORDS[normalized]) {
    const c = CITY_COORDS[normalized];
    return { lat: c!.lat, lng: c!.lng, country: c!.country, original: location, virtual: c!.virtual ?? false };
  }

  // Try removing state/country suffix
  const parts = normalized.split(',');
  if (parts.length > 1) {
    const city = parts[0]!.trim();
    if (CITY_COORDS[city]) {
      const c = CITY_COORDS[city]!;
      return { lat: c.lat, lng: c.lng, country: c.country, original: location, virtual: c.virtual ?? false };
    }
  }

  // Try fuzzy match (contains)
  for (const [key, coords] of Object.entries(CITY_COORDS)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return { lat: coords.lat, lng: coords.lng, country: coords.country, original: location, virtual: coords.virtual ?? false };
    }
  }

  return null;
}

// ---------- ICS Parser ----------

function parseICS(icsText: string): TechEvent[] {
  const events: TechEvent[] = [];
  const eventBlocks = icsText.split('BEGIN:VEVENT').slice(1);

  for (const block of eventBlocks) {
    const summaryMatch = block.match(/SUMMARY:(.+)/);
    const locationMatch = block.match(/LOCATION:(.+)/);
    const dtstartMatch = block.match(/DTSTART;VALUE=DATE:(\d+)/);
    const dtendMatch = block.match(/DTEND;VALUE=DATE:(\d+)/);
    const urlMatch = block.match(/URL:(.+)/);
    const uidMatch = block.match(/UID:(.+)/);

    if (summaryMatch && dtstartMatch) {
      const summary = summaryMatch[1]!.trim();
      const location = locationMatch ? locationMatch[1]!.trim() : '';
      const startDate = dtstartMatch[1]!;
      const endDate = dtendMatch ? dtendMatch[1]! : startDate;
      const url = urlMatch ? urlMatch[1]!.trim() : '';
      const uid = uidMatch ? uidMatch[1]!.trim() : '';

      // Determine event type
      let type = 'other';
      if (summary.startsWith('Earnings:')) type = 'earnings';
      else if (summary.startsWith('IPO')) type = 'ipo';
      else if (location) type = 'conference';

      // Parse coordinates if location exists
      const coords = normalizeLocation(location || null);

      events.push({
        id: uid,
        title: summary,
        type,
        location: location,
        coords: coords ?? undefined,
        startDate: `${startDate.slice(0, 4)}-${startDate.slice(4, 6)}-${startDate.slice(6, 8)}`,
        endDate: `${endDate.slice(0, 4)}-${endDate.slice(4, 6)}-${endDate.slice(6, 8)}`,
        url: url,
        source: 'techmeme',
        description: '',
      });
    }
  }

  return events.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

// ---------- RSS Parser ----------

function parseDevEventsRSS(rssText: string): TechEvent[] {
  const events: TechEvent[] = [];

  // Simple regex-based RSS parsing for edge runtime
  const itemMatches = rssText.matchAll(/<item>([\s\S]*?)<\/item>/g);

  for (const match of itemMatches) {
    const item = match[1]!;

    const titleMatch = item.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/);
    const linkMatch = item.match(/<link>(.*?)<\/link>/);
    const descMatch = item.match(/<description><!\[CDATA\[(.*?)\]\]><\/description>|<description>(.*?)<\/description>/s);
    const guidMatch = item.match(/<guid[^>]*>(.*?)<\/guid>/);

    const title = titleMatch ? (titleMatch[1] ?? titleMatch[2]) : null;
    const link = linkMatch ? linkMatch[1] ?? '' : '';
    const description = descMatch ? (descMatch[1] ?? descMatch[2] ?? '') : '';
    const guid = guidMatch ? guidMatch[1] ?? '' : '';

    if (!title) continue;

    // Parse date from description: "EventName is happening on Month Day, Year"
    const dateMatch = description.match(/on\s+(\w+\s+\d{1,2},?\s+\d{4})/i);
    let startDate: string | null = null;
    if (dateMatch) {
      const parsed = new Date(dateMatch[1]!);
      if (!Number.isNaN(parsed.getTime())) {
        startDate = parsed.toISOString().split('T')[0]!;
      }
    }

    // Parse location from description: various formats
    let location: string | null = null;
    // "... on January 22, 2027 in Madrid, Spain, Europe. More information: ..."
    const locationMatch = description.match(/\d{4} in ([^.]+?)(?:, (?:Africa|Asia|Europe|North America|South America|Oceania))?\. /);
    if (locationMatch) {
      location = locationMatch[1]!.trim();
    }
    // Check for "Online" events
    if (/\d{4}, online/i.test(description)) {
      location = 'Online';
    }

    // Skip events without valid dates or in the past
    if (!startDate) continue;
    const eventDate = new Date(startDate);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    if (eventDate < now) continue;

    const coords = location && location !== 'Online' ? normalizeLocation(location) : null;

    events.push({
      id: guid || `dev-events-${title.slice(0, 20)}`,
      title: title,
      type: 'conference',
      location: location || '',
      coords: coords ?? (location === 'Online' ? { lat: 0, lng: 0, country: 'Virtual', original: 'Online', virtual: true } : undefined),
      startDate: startDate,
      endDate: startDate, // RSS doesn't have end date
      url: link,
      source: 'dev.events',
      description: '',
    });
  }

  return events;
}

// ---------- Fetch ----------

/** Every upcoming event, oldest first. */
async function fetchTechEvents(): Promise<TechEvent[]> {
  const [icsText, rssText] = await Promise.all([fetchSource(ICS_URL), fetchSource(DEV_EVENTS_RSS)]);
  const events = [...(icsText ? parseICS(icsText) : []), ...(rssText ? parseDevEventsRSS(rssText) : [])];

  // The two calendars overlap: match on the start of the title and the year.
  const seen = new Set<string>();
  return events
    .filter((e) => {
      const key = e.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30) + e.startDate.slice(0, 4);
      return seen.has(key) ? false : seen.add(key);
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

// ---------- Geocode + filter ----------

function geocodeEvents(events: TechEvent[]): TechEvent[] {
  return events.map(e => {
    if (e.coords) return e;
    const coords = normalizeLocation(e.location || null);
    return coords ? { ...e, coords } : e;
  });
}

function filterEvents(
  events: TechEvent[],
  req: ListTechEventsRequest,
): ListTechEventsResponse {
  const { type, mappable } = req;
  // Requests leave unset numbers at 0.
  const limit = clampInt(req.limit || undefined, 50, 1, 200);
  const days = clampInt(req.days || undefined, 90, 1, 365);

  let filtered = [...events];

  if (type && type !== 'all') {
    filtered = filtered.filter(e => e.type === type);
  }
  if (mappable) {
    filtered = filtered.filter(e => e.coords && !e.coords.virtual);
  }
  if (days > 0) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + days);
    filtered = filtered.filter(e => new Date(e.startDate) <= cutoff);
  }
  if (limit > 0) {
    filtered = filtered.slice(0, limit);
  }

  const conferences = filtered.filter(e => e.type === 'conference');
  const mappableCount = conferences.filter(e => e.coords && !e.coords.virtual).length;

  return {
    success: true,
    count: filtered.length,
    conferenceCount: conferences.length,
    mappableCount,
    lastUpdated: new Date().toISOString(),
    events: filtered,
    error: '',
  };
}

// ---------- Handler ----------

export async function listTechEvents(
  _ctx: ServerContext,
  req: ListTechEventsRequest,
): Promise<ListTechEventsResponse> {
  try {
    const cached = await cachedFetchJson<{ events: TechEvent[] }>(EVENTS_CACHE_KEY, EVENTS_CACHE_TTL, async () => {
      const events = await fetchTechEvents();
      return events.length > 0 ? { events } : null;
    });
    return filterEvents(geocodeEvents(cached?.events ?? []), req);
  } catch (error) {
    return {
      success: false,
      count: 0,
      conferenceCount: 0,
      mappableCount: 0,
      lastUpdated: new Date().toISOString(),
      events: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
