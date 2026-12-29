import { Panel, type PanelOptions } from './Panel';
import { t } from '@/services/i18n';
import { escapeHtml, sanitizeUrl } from '@/utils/sanitize';

const REFRESH_MS = 10 * 60 * 1000;

/** Panel that loads one small feed on its own timer and renders it as HTML. */
export abstract class LiveFeedPanel<T> extends Panel {
  private timer: ReturnType<typeof setInterval> | null = null;
  protected data: T | null = null;

  constructor(options: PanelOptions, refreshMs = REFRESH_MS) {
    super(options);
    this.showLoading();
    // Runs after the subclass has set its own fields.
    queueMicrotask(() => void this.fetchData());
    this.timer = setInterval(() => void this.fetchData(), refreshMs);
  }

  protected abstract load(): Promise<T>;
  protected abstract renderHtml(data: T): string;

  public async fetchData(): Promise<void> {
    try {
      this.data = await this.load();
      this.rerender();
      this.setDataBadge('live');
    } catch (error) {
      if (this.isAbortError(error)) return;
      console.warn(`[${this.getId()}]`, error);
      if (this.data) this.setDataBadge('cached');
      else this.showError(t('common.noDataShort'), () => void this.fetchData());
    }
  }

  protected rerender(): void {
    if (this.data) this.setContent(this.renderHtml(this.data));
  }

  public destroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    super.destroy();
  }
}

export interface FeedCard { url: string; meta: string[]; tag?: { text: string; tone: string }; title: string; summary?: string }

export function feedCard({ url, meta, tag, title, summary }: FeedCard): string {
  const parts = [
    ...(tag ? [`<span class="pan-tag pan-tag--${escapeHtml(tag.tone)}">${escapeHtml(tag.text)}</span>`] : []),
    ...meta.filter(Boolean).map((m) => `<span>${escapeHtml(m)}</span>`),
  ];
  return `<a class="pan-card" href="${escapeHtml(sanitizeUrl(url))}" target="_blank" rel="noopener noreferrer">
    <div class="pan-card__meta">${parts.join('<span class="pan-dot">·</span>')}</div>
    <div class="pan-card__title">${escapeHtml(title)}</div>
    ${summary ? `<div class="pan-card__summary">${escapeHtml(summary)}</div>` : ''}
  </a>`;
}

/** Credit line that most open data licences ask for. */
export function sourceLine(text: string, url: string): string {
  return `<div class="feed-source">Source: <a href="${escapeHtml(sanitizeUrl(url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(text)}</a></div>`;
}

/** Wording and link that CoinGecko's API terms ask for. */
export const COINGECKO = '<div class="feed-source feed-source--coingecko">Powered by <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">CoinGecko</a></div>';

export function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (!Number.isFinite(minutes)) return '';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 1440)}d ago`;
}
