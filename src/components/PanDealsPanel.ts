import { LiveFeedPanel, feedCard, sourceLine, timeAgo } from './LiveFeedPanel';
import { t } from '@/services/i18n';
import { fetchPanDeals, type PanDeal } from '@/services/pan';

/** Mergers, financings and bids collected by PAN. */
export class PanDealsPanel extends LiveFeedPanel<PanDeal[]> {
  constructor() {
    super({ id: 'pan-deals', title: t('panels.panDeals'), infoTooltip: t('components.panDeals.infoTooltip'), showCount: true }, 30 * 60 * 1000);
  }

  protected load(): Promise<PanDeal[]> {
    return fetchPanDeals(this.signal);
  }

  protected renderHtml(deals: PanDeal[]): string {
    this.setCount(deals.length);
    return `<div class="pan-list">${deals.map((d) => feedCard({
      url: d.url,
      tag: { text: d.value, tone: 'biz' },
      meta: [d.kicker, d.location, timeAgo(d.publishedAt)],
      title: d.title,
    })).join('')}</div>${sourceLine('PAN', 'https://pan.parallax.kr')}`;
  }
}
