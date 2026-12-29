/** Topic feeds and place context, both read from PAN. */
import type { Hotspot } from '@/types';
import { t } from '@/services/i18n';
import { fetchPanTimeline, fetchPanTopic, type PanArticle } from '@/services/pan';

export interface IntelTopic {
  id: string;
  name: string;
  icon: string;
  description: string;
}

const TOPICS: Array<Pick<IntelTopic, 'id' | 'icon'>> = [
  { id: 'military', icon: '⚔️' },
  { id: 'cyber', icon: '🔓' },
  { id: 'nuclear', icon: '☢️' },
  { id: 'sanctions', icon: '🚫' },
  { id: 'intelligence', icon: '🕵️' },
  { id: 'maritime', icon: '🚢' },
];

export function getIntelTopics(): IntelTopic[] {
  return TOPICS.map((topic) => ({
    ...topic,
    name: t(`intel.topics.${topic.id}.name`),
    description: t(`intel.topics.${topic.id}.description`),
  }));
}

export function fetchTopicArticles(topic: IntelTopic): Promise<PanArticle[]> {
  return fetchPanTopic(topic.id);
}

/** Recent articles that name the hotspot or one of its keywords. */
export async function fetchHotspotContext(hotspot: Hotspot): Promise<PanArticle[]> {
  const words = [hotspot.name, ...hotspot.keywords].map((w) => w.toLowerCase()).filter((w) => w.length > 3);
  const articles = await fetchPanTimeline();
  return articles.filter((a) => {
    const text = `${a.title} ${a.summary}`.toLowerCase();
    return words.some((w) => text.includes(w));
  });
}
