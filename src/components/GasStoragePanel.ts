import { LiveFeedPanel, sourceLine } from './LiveFeedPanel';
import { t } from '@/services/i18n';
import { escapeHtml } from '@/utils/sanitize';
import { fetchLiveFeed } from '@/services/live-feed';

interface GasStorageFeed {
  release_date: string;
  current_week: string;
  series: Array<{
    name: string;
    data: Array<[string, number]>;
    calculated: { net_change: number; 'pct-change_yrago': number; 'pct-chg_5yr-avg': number };
  }>;
}

const signed = (value: number, unit = '') => `${value > 0 ? '+' : ''}${value}${unit}`;

/** Working gas in US underground storage, published every week by the EIA. */
export class GasStoragePanel extends LiveFeedPanel<GasStorageFeed> {
  constructor() {
    super({ id: 'gas-storage', title: t('panels.gasStorage'), infoTooltip: t('components.gasStorage.infoTooltip') }, 6 * 60 * 60 * 1000);
  }

  protected load(): Promise<GasStorageFeed> {
    return fetchLiveFeed<GasStorageFeed>('gas-storage', this.signal);
  }

  protected renderHtml({ series, current_week: week }: GasStorageFeed): string {
    const total = series[0];
    const stat = (value: string, label: string) => `<div class="feed-stat"><span class="feed-stat__value">${escapeHtml(value)}</span><span class="feed-stat__label">${label}</span></div>`;
    return `
      ${total ? `<div class="feed-stats">
        ${stat(`${total.data[0]?.[1].toLocaleString('en-US') ?? '-'} Bcf`, 'Lower 48 total')}
        ${stat(`${signed(total.calculated.net_change)} Bcf`, 'Week change')}
        ${stat(signed(total.calculated['pct-change_yrago'], '%'), 'vs. last year')}
        ${stat(signed(total.calculated['pct-chg_5yr-avg'], '%'), 'vs. 5-year avg')}
      </div>` : ''}
      <div class="feed-section">By region, week ending ${escapeHtml(week)}</div>
      ${series.slice(1, 6).map((s) => `<div class="feed-row"><span style="text-transform:capitalize">${escapeHtml(s.name.replace(' region', ''))}</span>
        <span class="feed-row__side"><b>${s.data[0]?.[1].toLocaleString('en-US') ?? '-'}</b> Bcf <span>${signed(s.calculated.net_change)}</span></span></div>`).join('')}
      ${sourceLine('U.S. Energy Information Administration', 'https://ir.eia.gov/ngs/ngs.html')}`;
  }
}
