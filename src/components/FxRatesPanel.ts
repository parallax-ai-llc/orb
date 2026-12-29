import { LiveFeedPanel, sourceLine } from './LiveFeedPanel';
import { t } from '@/services/i18n';
import { escapeHtml } from '@/utils/sanitize';
import { getEcbFxRates, type EcbFxRate } from '@/services/economic';

const ORDER = ['USD', 'JPY', 'GBP', 'CNY', 'CHF', 'KRW', 'INR', 'CAD', 'AUD', 'SGD', 'HKD', 'TRY', 'ILS', 'BRL', 'ZAR', 'SEK', 'NOK', 'PLN'];

/** ECB reference rates, set once every working day. */
export class FxRatesPanel extends LiveFeedPanel<EcbFxRate[]> {
  constructor() {
    super({ id: 'fx-rates', title: t('panels.fxRates'), infoTooltip: t('components.fxRates.infoTooltip') }, 60 * 60 * 1000);
  }

  protected async load(): Promise<EcbFxRate[]> {
    const rates = await getEcbFxRates();
    if (rates.length === 0) throw new Error('no exchange rates');
    return rates;
  }

  protected renderHtml(rates: EcbFxRate[]): string {
    const rows = ORDER.flatMap((currency) => {
      const r = rates.find((x) => x.pair === `EUR${currency}`);
      if (!r) return [];
      const cls = r.change1d > 0 ? 'change-positive' : r.change1d < 0 ? 'change-negative' : '';
      return [`<div class="feed-row"><span>EUR/${currency}</span><span class="feed-row__side">
        <b>${r.rate.toLocaleString('en-US', { maximumFractionDigits: 4 })}</b>
        <span class="${cls}">${r.change1d > 0 ? '+' : ''}${r.change1d.toFixed(2)}%</span></span></div>`];
    });
    return `<div class="feed-section">Units per euro, change from the previous working day. Set ${escapeHtml(rates[0]!.date)}.</div>
      ${rows.join('')}${sourceLine('European Central Bank', 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/')}`;
  }
}
