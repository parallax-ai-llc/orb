import { LiveFeedPanel, feedCard, timeAgo } from './LiveFeedPanel';
import { t } from '@/services/i18n';
import { h } from '@/utils/dom-utils';
import { fetchPanTimeline, type PanArticle } from '@/services/pan';

const FILTERS: Array<{ id: string; label: string; match: (a: PanArticle) => boolean }> = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'breaking', label: 'Breaking', match: (a) => a.breaking },
  { id: 'war', label: 'War', match: (a) => a.category === 'war' },
  { id: 'energy', label: 'Energy', match: (a) => a.category === 'energy' },
  { id: 'business', label: 'Business', match: (a) => a.category === 'business' },
  { id: 'technology', label: 'Technology', match: (a) => a.category === 'technology' },
];

const TONES: Record<string, string> = { war: 'war', energy: 'energy', business: 'biz', technology: 'tech' };

/** News synthesized by PAN, Parallax AI's news service. */
export class PanPanel extends LiveFeedPanel<PanArticle[]> {
  private filter = FILTERS[0]!;

  constructor() {
    super({
      id: 'pan',
      title: t('panels.pan'),
      infoTooltip: t('components.pan.infoTooltip'),
      className: 'panel-wide',
      showCount: true,
    });
    this.element.querySelector('.panel-header-left')?.appendChild(
      h('a', { className: 'pan-source-badge', href: 'https://pan.parallax.kr', target: '_blank', rel: 'noopener noreferrer' }, 'pan.parallax.kr'),
    );
    const tabs = h('div', { className: 'panel-tabs' }, ...FILTERS.map((f) => h('button', {
      className: `panel-tab${f === this.filter ? ' active' : ''}`,
      onClick: (e: Event) => {
        this.filter = f;
        tabs.querySelectorAll('.panel-tab').forEach((b) => b.classList.toggle('active', b === e.currentTarget));
        this.rerender();
      },
    }, f.label)));
    this.element.insertBefore(tabs, this.content);
  }

  protected load(): Promise<PanArticle[]> {
    return fetchPanTimeline();
  }

  protected renderHtml(articles: PanArticle[]): string {
    const shown = articles.filter(this.filter.match);
    this.setCount(shown.length);
    if (shown.length === 0) return `<div class="panel-empty">${t('components.pan.empty')}</div>`;
    return `<div class="pan-list">${shown.map((a) => feedCard({
      url: a.url,
      tag: { text: a.category, tone: TONES[a.category] ?? 'news' },
      meta: [a.breaking ? 'Breaking' : '', timeAgo(a.publishedAt), a.countries.join(' ')],
      title: a.title,
      summary: a.summary,
    })).join('')}</div>`;
  }
}
