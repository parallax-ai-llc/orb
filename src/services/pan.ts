/** News from PAN (pan.parallax.kr), Parallax AI's news synthesis service. */
import { fetchLiveFeed } from './live-feed';

export interface PanArticle {
  slug: string;
  title: string;
  summary: string;
  url: string;
  category: string;
  countries: string[];
  leans: { left: number; center: number; right: number } | null;
  breaking: boolean;
  publishedAt: string;
}

export interface PanDeal {
  id: string;
  value: string;
  kicker: string;
  title: string;
  location: string;
  publishedAt: string;
  url: string;
}

const TIMELINE_TTL_MS = 5 * 60 * 1000;
let timeline: { at: number; items: Promise<PanArticle[]> } | null = null;

/** Latest articles. Panels, the map and country pages share one request. */
export function fetchPanTimeline(): Promise<PanArticle[]> {
  if (!timeline || Date.now() - timeline.at > TIMELINE_TTL_MS) {
    const items = fetchLiveFeed<{ items: PanArticle[] }>('pan-timeline').then((r) => r.items);
    timeline = { at: Date.now(), items };
    items.catch(() => { timeline = null; });
  }
  return timeline.items;
}

export async function fetchPanTopic(topic: string): Promise<PanArticle[]> {
  return (await fetchLiveFeed<{ items: PanArticle[] }>(`pan-topic-${topic}`)).items;
}

export async function fetchPanDeals(signal?: AbortSignal): Promise<PanDeal[]> {
  return (await fetchLiveFeed<{ items: PanDeal[] }>('pan-deals', signal)).items;
}
