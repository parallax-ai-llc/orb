import { LiveFeedPanel, feedCard, sourceLine } from './LiveFeedPanel';
import { t } from '@/services/i18n';
import { fetchLiveFeed } from '@/services/live-feed';

interface KevFeed {
  total: number;
  items: Array<{ id: string; vendor: string; product: string; name: string; description: string; added: string; due: string; ransomware: boolean; url: string }>;
}

/** Vulnerabilities that CISA has confirmed as exploited. */
export class KevPanel extends LiveFeedPanel<KevFeed> {
  constructor() {
    super({ id: 'exploited-vulns', title: t('panels.exploitedVulns'), infoTooltip: t('components.exploitedVulns.infoTooltip'), showCount: true }, 60 * 60 * 1000);
  }

  protected load(): Promise<KevFeed> {
    return fetchLiveFeed<KevFeed>('kev', this.signal);
  }

  protected renderHtml({ items, total }: KevFeed): string {
    this.setCount(total);
    return `<div class="pan-list">${items.map((v) => feedCard({
      url: v.url,
      tag: v.ransomware ? { text: 'Ransomware', tone: 'war' } : { text: v.vendor, tone: 'tech' },
      meta: [v.id, `added ${v.added}`, `fix by ${v.due}`],
      title: v.name,
      summary: v.description.length > 220 ? `${v.description.slice(0, 217)}...` : v.description,
    })).join('')}</div>${sourceLine('CISA KEV catalog (CC0)', 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog')}`;
  }
}
