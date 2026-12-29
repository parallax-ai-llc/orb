/** US State Department travel advisories (public domain). */
import { countryCode } from './countries';
import { fetchJson, withRetry } from './http';
import { SNAPSHOTS } from './snapshots';

interface Advisories {
  advisories: unknown[];
  byCountry: Record<string, string>;
}

export async function securityAdvisories(): Promise<Advisories> {
  const data = await withRetry(() => fetchJson<Advisories>(`${SNAPSHOTS}/advisories.json`));
  if (!data.advisories?.length) throw new Error('advisories snapshot is empty');
  return data;
}

const ADVISORY_LEVELS: Record<string, string> = { 1: 'normal', 2: 'caution', 3: 'reconsider', 4: 'do-not-travel' };

/** Reads the list from the State Department. Runs in GitHub Actions, because it often refuses Cloudflare. */
export async function buildSecurityAdvisories(): Promise<Advisories> {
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
