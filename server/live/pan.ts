/**
 * PAN (pan.parallax.kr), the news synthesis service run by Parallax AI.
 *
 * Only documented public read paths are used. PAN limits readers per minute and
 * answers one read at a time per instance, so every call here is cached and
 * calls that need several pages run one after another.
 */
import { countryCode } from './countries';
import { fetchJson } from './http';

const PAN_API = 'https://api.parallax.kr';
const PAN_SITE = 'https://pan.parallax.kr';

interface PanApiArticle {
  id: string; slug: string; title: string; excerpt: string | null; category: string; relatedCountries: string[];
  sentiments: { positive?: number; neutral?: number; negative?: number } | null;
  leans: { left: number; center: number; right: number } | null;
  isBreaking: boolean; publishedAt: string | null;
}

export interface PanArticle {
  slug: string; title: string; summary: string; url: string; category: string; countries: string[];
  leans: PanApiArticle['leans']; breaking: boolean; publishedAt: string;
}

export interface PanDeal { id: string; value: string; kicker: string; title: string; location: string; publishedAt: string; url: string }

function toArticle(a: PanApiArticle): PanArticle {
  return {
    slug: a.slug,
    title: a.title,
    summary: a.excerpt ?? '',
    url: `${PAN_SITE}/article/${encodeURIComponent(a.slug)}`,
    category: a.category,
    countries: a.relatedCountries,
    leans: a.leans,
    breaking: a.isBreaking,
    publishedAt: a.publishedAt ?? '',
  };
}

const TIMELINE_PAGES = 4; // PAN returns 20 articles a page

export async function panTimeline(): Promise<{ items: PanArticle[] }> {
  const items: PanArticle[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < TIMELINE_PAGES; i++) {
    const query: string = `limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    let page: { items: PanApiArticle[]; nextCursor: string | null };
    try {
      page = await fetchJson(`${PAN_API}/news/timeline?${query}`);
    } catch (error) {
      if (items.length === 0) throw error;
      break;
    }
    items.push(...page.items.map(toArticle));
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  if (items.length === 0) throw new Error('PAN timeline is empty');
  return { items };
}

/** One search word per topic: PAN matches the phrase as written. */
export const PAN_TOPICS: Record<string, string[]> = {
  military: ['military', 'airstrike', 'troops'],
  cyber: ['cyber', 'ransomware', 'breach'],
  nuclear: ['nuclear', 'uranium', 'IAEA'],
  sanctions: ['sanctions', 'tariff', 'embargo'],
  intelligence: ['espionage', 'spy', 'surveillance'],
  maritime: ['Hormuz', 'naval', 'warship'],
};

export async function panTopic(topic: string): Promise<{ items: PanArticle[] }> {
  const words = PAN_TOPICS[topic];
  if (!words) throw new Error(`unknown PAN topic ${topic}`);
  const found = new Map<string, PanArticle>();
  let failure: unknown;
  for (const word of words) {
    try {
      const page = await fetchJson<{ items: PanApiArticle[] }>(`${PAN_API}/news/search?q=${encodeURIComponent(word)}&limit=12`);
      for (const a of page.items) found.set(a.slug, toArticle(a));
    } catch (error) {
      failure = error;
    }
  }
  if (found.size === 0) throw failure ?? new Error(`PAN has no articles on ${topic}`);
  return { items: [...found.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 20) };
}

export async function panDeals(): Promise<{ items: PanDeal[] }> {
  const page = await fetchJson<{ items: Array<{ id: string; value: string; kicker: string; title: string; location: string | null; publishedAt: string; articleSlug: string | null }> }>(`${PAN_API}/deals?limit=30`);
  const items = page.items.map((d) => ({
    id: d.id, value: d.value, kicker: d.kicker, title: d.title, location: d.location ?? '', publishedAt: d.publishedAt,
    url: d.articleSlug ? `${PAN_SITE}/article/${encodeURIComponent(d.articleSlug)}` : PAN_SITE,
  })).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  if (items.length === 0) throw new Error('PAN has no deals');
  return { items };
}

/** PAN categories each dashboard leads with. */
const FOCUS: Record<string, string[]> = { full: ['war', 'news'], tech: ['technology'], finance: ['business'], commodity: ['energy', 'business'], energy: ['energy'] };

/** Shape read by the AI Insights panel. PAN has already merged several outlets into each article. */
export function panInsights({ items }: { items: PanArticle[] }, variant = 'full') {
  const focus = FOCUS[variant] ?? FOCUS.full!;
  const THREAT: Record<string, [category: string, level: string]> = {
    war: ['conflict', 'high'], energy: ['economic', 'elevated'], business: ['economic', 'moderate'], technology: ['general', 'moderate'],
  };
  const day = items.filter((a) => Date.now() - Date.parse(a.publishedAt) < 36 * 3_600_000);
  // Quiet days on a narrow subject reach back over the whole timeline.
  const pool = day.filter((a) => focus.includes(a.category)).length >= 5 ? day : items;
  const score = (a: PanArticle) => (a.breaking ? 40 : 0) + (focus.includes(a.category) ? 60 - 15 * focus.indexOf(a.category) : 0);
  const top = [...pool].sort((a, b) => score(b) - score(a) || b.publishedAt.localeCompare(a.publishedAt)).slice(0, 8);
  const lead = top[0]!;
  return {
    worldBrief: lead.summary || lead.title,
    briefProvider: 'PAN',
    status: 'ok' as const,
    topStories: top.map((a) => {
      const [category, threatLevel] = THREAT[a.category] ?? ['general', a.breaking ? 'elevated' : 'moderate'];
      return {
        primaryTitle: a.title,
        primarySource: 'PAN',
        primaryLink: a.url,
        pubDate: a.publishedAt,
        sourceCount: 1,
        importanceScore: score(a),
        velocity: { level: 'normal', sourcesPerHour: 0 },
        isAlert: a.breaking && a.category === 'war',
        category,
        threatLevel,
        countryCode: a.countries[0] ?? (countryCode(a.title) || null),
      };
    }),
    generatedAt: new Date().toISOString(),
    clusterCount: pool.length,
    multiSourceCount: 0,
    fastMovingCount: 0,
  };
}
