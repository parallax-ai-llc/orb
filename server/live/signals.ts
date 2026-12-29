/** Signals added by Orb: known exploited vulnerabilities and space weather. */
import { fetchJson } from './http';

export interface KevItem {
  id: string; vendor: string; product: string; name: string; description: string;
  added: string; due: string; ransomware: boolean; url: string;
}

/** CISA Known Exploited Vulnerabilities (CC0 1.0). */
export async function exploitedVulnerabilities(): Promise<{ items: KevItem[]; total: number; released: string }> {
  const feed = await fetchJson<{
    count: number; dateReleased: string;
    vulnerabilities: Array<{
      cveID: string; vendorProject: string; product: string; vulnerabilityName: string; dateAdded: string;
      shortDescription: string; dueDate: string; knownRansomwareCampaignUse: string;
    }>;
  }>('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json');
  return {
    total: feed.count,
    released: feed.dateReleased,
    items: [...feed.vulnerabilities].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded)).slice(0, 40).map((v) => ({
      id: v.cveID, vendor: v.vendorProject, product: v.product, name: v.vulnerabilityName, description: v.shortDescription,
      added: v.dateAdded, due: v.dueDate, ransomware: v.knownRansomwareCampaignUse === 'Known',
      url: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(v.cveID)}`,
    })),
  };
}

type Scale = { Scale: string | null; Text: string | null };

/** NOAA Space Weather Prediction Center (public domain). */
export async function spaceWeather() {
  const base = 'https://services.swpc.noaa.gov/products';
  const [scales, kIndex, notices] = await Promise.all([
    fetchJson<Record<string, { DateStamp: string; R: Scale; S: Scale; G: Scale }>>(`${base}/noaa-scales.json`),
    fetchJson<Array<{ time_tag: string; kp: number; observed: string }>>(`${base}/noaa-planetary-k-index-forecast.json`),
    fetchJson<Array<{ product_id: string; issue_datetime: string; message: string }>>(`${base}/alerts.json`),
  ]);
  const day = (key: string) => {
    const d = scales[key];
    return d ? { date: d.DateStamp, radio: Number(d.R.Scale) || 0, radiation: Number(d.S.Scale) || 0, geomagnetic: Number(d.G.Scale) || 0 } : null;
  };
  return {
    now: day('0'),
    forecast: ['1', '2', '3'].map(day).filter(Boolean),
    kp: kIndex.slice(-40).map((k) => ({ time: `${k.time_tag}Z`, value: Number(k.kp), predicted: k.observed !== 'observed' })),
    alerts: notices.slice(0, 8).map((n) => ({
      id: `${n.product_id}-${n.issue_datetime}`,
      issuedAt: `${n.issue_datetime.replace(' ', 'T')}Z`,
      title: n.message.match(/(?:WARNING|ALERT|WATCH|SUMMARY)(?::| EXTENDED| CONDITION)[^\r\n]*/i)?.[0].trim() ?? n.product_id,
    })),
    fetchedAt: Date.now(),
  };
}
