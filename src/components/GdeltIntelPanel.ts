import { LiveFeedPanel, feedCard, sourceLine, timeAgo } from './LiveFeedPanel';
import { t } from '@/services/i18n';
import { h } from '@/utils/dom-utils';
import { getIntelTopics, fetchTopicArticles, type IntelTopic } from '@/services/gdelt-intel';
import type { PanArticle } from '@/services/pan';

/** News by security topic. The panel id is kept so saved layouts still find it. */
export class GdeltIntelPanel extends LiveFeedPanel<PanArticle[]> {
  private topic: IntelTopic = getIntelTopics()[0]!;
  private readonly byTopic = new Map<string, PanArticle[]>();
  private readonly tabs: HTMLElement;

  constructor() {
    super({
      id: 'gdelt-intel',
      title: t('panels.gdeltIntel'),
      showCount: true,
      infoTooltip: t('components.gdeltIntel.infoTooltip'),
      defaultRowSpan: 2,
    });
    this.tabs = h('div', { className: 'panel-tabs' },
      ...getIntelTopics().map((topic) =>
        h('button', {
          className: `panel-tab ${topic.id === this.topic.id ? 'active' : ''}`,
          dataset: { topicId: topic.id },
          title: topic.description,
          onClick: () => this.select(topic),
        },
          h('span', { className: 'tab-icon' }, topic.icon),
          h('span', { className: 'tab-label' }, topic.name),
        ),
      ),
    );
    this.element.insertBefore(this.tabs, this.content);
  }

  private select(topic: IntelTopic): void {
    if (topic.id === this.topic.id) return;
    this.topic = topic;
    this.tabs.querySelectorAll<HTMLElement>('.panel-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.topicId === topic.id);
    });
    this.data = this.byTopic.get(topic.id) ?? null;
    if (this.data) this.rerender();
    else this.showLoading();
    void this.fetchData();
  }

  protected async load(): Promise<PanArticle[]> {
    const topic = this.topic;
    const items = await fetchTopicArticles(topic);
    this.byTopic.set(topic.id, items);
    // The reader may have moved to another tab while this one was loading.
    return topic.id === this.topic.id ? items : (this.byTopic.get(this.topic.id) ?? items);
  }

  protected renderHtml(items: PanArticle[]): string {
    this.setCount(items.length);
    return `<div class="pan-list">${items.map((a) => feedCard({
      url: a.url,
      meta: [a.countries.slice(0, 3).join(', '), timeAgo(a.publishedAt)],
      title: a.title,
    })).join('')}</div>${sourceLine('PAN', 'https://pan.parallax.kr')}`;
  }
}
