import { LiveFeedPanel, sourceLine, timeAgo } from './LiveFeedPanel';
import { t } from '@/services/i18n';
import { escapeHtml } from '@/utils/sanitize';
import { fetchLiveFeed } from '@/services/live-feed';

interface ScaleDay { date: string; radio: number; radiation: number; geomagnetic: number }
interface SpaceWeatherFeed {
  now: ScaleDay | null;
  forecast: ScaleDay[];
  kp: Array<{ time: string; value: number; predicted: boolean }>;
  alerts: Array<{ id: string; issuedAt: string; title: string }>;
}

const LEVEL_COLORS = ['#22c55e', '#eab308', '#f59e0b', '#f97316', '#ef4444', '#b91c1c'];
const kpColor = (kp: number) => LEVEL_COLORS[Math.max(0, Math.min(5, Math.floor(kp) - 4))]!;

/** Solar storms degrade GPS, HF radio, satellites and power grids. */
export class SpaceWeatherPanel extends LiveFeedPanel<SpaceWeatherFeed> {
  constructor() {
    super({ id: 'space-weather', title: t('panels.spaceWeather'), infoTooltip: t('components.spaceWeather.infoTooltip') });
  }

  protected load(): Promise<SpaceWeatherFeed> {
    return fetchLiveFeed<SpaceWeatherFeed>('space-weather', this.signal);
  }

  protected renderHtml({ now, forecast, kp, alerts }: SpaceWeatherFeed): string {
    const scale = (letter: string, label: string, level: number) => `
      <div class="feed-stat">
        <span class="feed-stat__value" style="color:${LEVEL_COLORS[level] ?? LEVEL_COLORS[0]}">${letter}${level}</span>
        <span class="feed-stat__label">${label}</span>
      </div>`;
    const bars = kp.map((k) => {
      const height = Math.max(2, (k.value / 9) * 48);
      return `<span class="feed-bar" style="height:${height.toFixed(0)}px;background:${kpColor(k.value)};opacity:${k.predicted ? 0.45 : 1}" title="Kp ${k.value.toFixed(1)}${k.predicted ? ' (forecast)' : ''}, ${escapeHtml(k.time.slice(0, 16).replace('T', ' '))} UTC"></span>`;
    }).join('');
    const worst = Math.max(0, ...forecast.map((d) => d.geomagnetic));
    return `
      <div class="feed-stats">
        ${scale('R', 'Radio blackout', now?.radio ?? 0)}
        ${scale('S', 'Radiation storm', now?.radiation ?? 0)}
        ${scale('G', 'Geomagnetic storm', now?.geomagnetic ?? 0)}
        ${scale('G', '3-day forecast', worst)}
      </div>
      <div class="feed-section">Planetary K-index, 3-hour steps. Faded bars are the forecast.</div>
      <div class="feed-bars">${bars}</div>
      <div class="feed-section">Latest notices</div>
      ${alerts.map((a) => `<div class="feed-row"><span>${escapeHtml(a.title)}</span><span class="feed-row__side">${timeAgo(a.issuedAt)}</span></div>`).join('')}
      ${sourceLine('NOAA Space Weather Prediction Center', 'https://www.swpc.noaa.gov/')}`;
  }
}
