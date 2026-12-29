import { Panel } from './Panel';
import { mlWorker } from '@/services/ml-worker';
import { signalAggregator, type RegionalConvergence } from '@/services/signal-aggregator';
import { focalPointDetector } from '@/services/focal-point-detector';
import { ingestNewsForCII, getCountryScore } from '@/services/country-instability';
import { getTheaterPostureSummaries } from '@/services/military-surge';
import { getCachedPosture } from '@/services/cached-theater-posture';
import { escapeHtml, sanitizeUrl } from '@/utils/sanitize';
import { SITE_VARIANT } from '@/config';
import { t } from '@/services/i18n';
import { fetchServerInsights, getServerInsights, type ServerInsights, type ServerInsightStory } from '@/services/insights-loader';
import { computeISQ } from '@/utils/signal-quality';

import type { ClusteredEvent, FocalPoint, MilitaryFlight } from '@/types';

export class InsightsPanel extends Panel {
  private lastConvergenceZones: RegionalConvergence[] = [];
  private lastFocalPoints: FocalPoint[] = [];
  private lastMilitaryFlights: MilitaryFlight[] = [];
  private updateGeneration = 0;

  constructor() {
    super({
      id: 'insights',
      title: t('panels.insights'),
      showCount: false,
      infoTooltip: t('components.insights.infoTooltip'),
    });
  }

  public setMilitaryFlights(flights: MilitaryFlight[]): void {
    this.lastMilitaryFlights = flights;
  }

  private setProgress(step: number, total: number, message: string): void {
    const percent = Math.round((step / total) * 100);
    this.setContent(`
      <div class="insights-progress">
        <div class="insights-progress-bar">
          <div class="insights-progress-fill" style="width: ${percent}%"></div>
        </div>
        <div class="insights-progress-info">
          <span class="insights-progress-step">${t('components.insights.step', { step: String(step), total: String(total) })}</span>
          <span class="insights-progress-message">${message}</span>
        </div>
      </div>
    `);
  }

  public async updateInsights(clusters: ClusteredEvent[]): Promise<void> {
    this.updateGeneration++;
    const thisGeneration = this.updateGeneration;

    const insights = getServerInsights() ?? await fetchServerInsights();
    if (this.updateGeneration !== thisGeneration) return;
    if (insights) {
      await this.updateFromServer(insights, clusters, thisGeneration);
      return;
    }
    this.setDataBadge('unavailable');
    this.setContent(`<div class="insights-empty">${t('components.insights.waitingForData')}</div>`);
  }

  private async updateFromServer(
    serverInsights: ServerInsights,
    clusters: ClusteredEvent[],
    thisGeneration: number,
  ): Promise<void> {
    const totalSteps = 2;

    try {
      // Step 1: Signal aggregation (client-side, depends on real-time map data)
      this.setProgress(1, totalSteps, t('components.insights.loadingServerInsights'));

      let signalSummary: ReturnType<typeof signalAggregator.getSummary>;
      let focalSummary: ReturnType<typeof focalPointDetector.analyze>;

      if (SITE_VARIANT === 'full') {
        const _cp = getCachedPosture()?.postures;
        const theaterPostures = _cp?.length
          ? _cp
          : (this.lastMilitaryFlights.length > 0 ? getTheaterPostureSummaries(this.lastMilitaryFlights) : []);
        if (theaterPostures.length > 0) {
          signalAggregator.ingestTheaterPostures(theaterPostures);
        }
        signalSummary = signalAggregator.getSummary();
        this.lastConvergenceZones = signalSummary.convergenceZones;
        focalSummary = focalPointDetector.analyze(clusters, signalSummary);
        this.lastFocalPoints = focalSummary.focalPoints;
        if (focalSummary.focalPoints.length > 0) {
          ingestNewsForCII(clusters);
          window.dispatchEvent(new CustomEvent('focal-points-ready'));
        }
      } else {
        this.lastConvergenceZones = [];
        this.lastFocalPoints = [];
      }

      if (this.updateGeneration !== thisGeneration) return;

      // Step 2: Re-sort server stories by ISQ (shallow copy to avoid mutating cache)
      this.setProgress(2, totalSteps, t('components.insights.analyzingSentiment'));
      const focalFnServer = (code: string) => {
        const fp = focalPointDetector.getFocalPointForCountry(code);
        return (fp && (fp.signalCount > 0 || fp.signalTypes.includes('active_strike'))) ? fp : null;
      };
      const isFocalReadyServer = () => (focalPointDetector.getLastSummary()?.topCountries.some(
        fp => fp.signalCount > 0 || fp.signalTypes.includes('active_strike')
      ) ?? false);
      const sortedStories = [...serverInsights.topStories].sort((a, b) => {
        const isqA = computeISQ(
          { sourceCount: a.sourceCount, isAlert: a.isAlert, threatLevel: a.threatLevel ?? undefined, countryCode: a.countryCode, velocity: a.velocity },
          focalFnServer, getCountryScore, isFocalReadyServer,
        );
        const isqB = computeISQ(
          { sourceCount: b.sourceCount, isAlert: b.isAlert, threatLevel: b.threatLevel ?? undefined, countryCode: b.countryCode, velocity: b.velocity },
          focalFnServer, getCountryScore, isFocalReadyServer,
        );
        return isqB.composite - isqA.composite;
      });

      // Sentiment classification uses positional indexing — must happen AFTER re-sort
      const titles = sortedStories.slice(0, 5).map(s => s.primaryTitle);
      let sentiments: Array<{ label: string; score: number }> | null = null;
      if (mlWorker.isAvailable) {
        sentiments = await mlWorker.classifySentiment(titles).catch(() => null);
      }

      if (this.updateGeneration !== thisGeneration) return;

      this.setDataBadge('live');
      this.renderServerInsights({ ...serverInsights, topStories: sortedStories }, sentiments);
    } catch (error) {
      console.error('[InsightsPanel] Error:', error);
      this.showError();
    }
  }

  private renderServerInsights(
    insights: ServerInsights,
    sentiments: Array<{ label: string; score: number }> | null,
  ): void {
    const briefHtml = insights.worldBrief ? this.renderWorldBrief(insights.worldBrief) : '';
    const focalPointsHtml = this.renderFocalPoints();
    const convergenceHtml = this.renderConvergenceZones();
    const sentimentOverview = this.renderSentimentOverview(sentiments);
    const storiesHtml = this.renderServerStories(insights.topStories, sentiments);
    const statsHtml = this.renderServerStats(insights);

    this.setContent(`
      ${briefHtml}
      ${focalPointsHtml}
      ${convergenceHtml}
      ${sentimentOverview}
      ${statsHtml}
      <div class="insights-section">
        <div class="insights-section-title">${t('components.insights.breakingConfirmed')}</div>
        ${storiesHtml}
      </div>
    `);
  }

  private renderServerStories(
    stories: ServerInsightStory[],
    sentiments: Array<{ label: string; score: number }> | null,
  ): string {
    return stories.map((story, i) => {
      const sentiment = sentiments?.[i];
      const sentimentClass = sentiment?.label === 'negative' ? 'negative' :
        sentiment?.label === 'positive' ? 'positive' : 'neutral';

      const badges: string[] = [];

      if (story.sourceCount >= 3) {
        badges.push(`<span class="insight-badge confirmed">✓ ${t('components.insights.sources', { count: story.sourceCount })}</span>`);
      } else if (story.sourceCount >= 2) {
        badges.push(`<span class="insight-badge multi">${t('components.insights.sources', { count: story.sourceCount })}</span>`);
      }

      if (story.isAlert) {
        badges.push(`<span class="insight-badge alert">⚠ ${t('components.insights.alert')}</span>`);
      }

      const VALID_THREAT_LEVELS = ['critical', 'high', 'elevated', 'moderate', 'medium', 'low', 'info'];
      if (story.threatLevel === 'critical' || story.threatLevel === 'high') {
        const safeThreat = VALID_THREAT_LEVELS.includes(story.threatLevel) ? story.threatLevel : 'moderate';
        badges.push(`<span class="insight-badge velocity ${safeThreat}">${escapeHtml(story.category)}</span>`);
      }

      return `
        <div class="insight-story">
          <div class="insight-story-header">
            <span class="insight-sentiment-dot ${sentimentClass}"></span>
            <a class="insight-story-title" href="${escapeHtml(sanitizeUrl(story.primaryLink))}" target="_blank" rel="noopener">${escapeHtml(story.primaryTitle)}</a>
          </div>
          ${badges.length > 0 ? `<div class="insight-badges">${badges.join('')}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  private renderServerStats(insights: ServerInsights): string {
    return `
      <div class="insights-stats">
        <div class="insight-stat">
          <span class="insight-stat-value">${insights.topStories.filter((s) => s.isAlert).length}</span>
          <span class="insight-stat-label">${t('components.insights.alertsLabel')}</span>
        </div>
        <div class="insight-stat">
          <span class="insight-stat-value">${insights.clusterCount}}</span>
          <span class="insight-stat-label">${t('components.insights.clusters')}</span>
        </div>
      </div>
    `;
  }

  private renderWorldBrief(brief: string): string {
    const heading =
      SITE_VARIANT === 'tech'      ? `🚀 ${t('components.insights.briefTech')}`
    : SITE_VARIANT === 'commodity' ? `⛏️ ${t('components.insights.briefCommodity')}`
    : SITE_VARIANT === 'energy'    ? `⚡ ${t('components.insights.briefEnergy')}`
    :                                `🌍 ${t('components.insights.briefWorld')}`;
    return `
      <div class="insights-brief">
        <div class="insights-section-title">${heading}</div>
        <div class="insights-brief-text">${escapeHtml(brief)}</div>
      </div>
    `;
  }

  private renderSentimentOverview(sentiments: Array<{ label: string; score: number }> | null): string {
    if (!sentiments || sentiments.length === 0) {
      return '';
    }

    const negative = sentiments.filter(s => s.label === 'negative').length;
    const positive = sentiments.filter(s => s.label === 'positive').length;
    const neutral = sentiments.length - negative - positive;

    const total = sentiments.length;
    const negPct = Math.round((negative / total) * 100);
    const neuPct = Math.round((neutral / total) * 100);
    const posPct = 100 - negPct - neuPct;

    let toneLabel = t('components.insights.toneMixed');
    let toneClass = 'neutral';
    if (negative > positive + neutral) {
      toneLabel = t('components.insights.toneNegative');
      toneClass = 'negative';
    } else if (positive > negative + neutral) {
      toneLabel = t('components.insights.tonePositive');
      toneClass = 'positive';
    }

    return `
      <div class="insights-sentiment-bar">
        <div class="sentiment-bar-track">
          <div class="sentiment-bar-negative" style="width: ${negPct}%"></div>
          <div class="sentiment-bar-neutral" style="width: ${neuPct}%"></div>
          <div class="sentiment-bar-positive" style="width: ${posPct}%"></div>
        </div>
        <div class="sentiment-bar-labels">
          <span class="sentiment-label negative">${negative}</span>
          <span class="sentiment-label neutral">${neutral}</span>
          <span class="sentiment-label positive">${positive}</span>
        </div>
        <div class="sentiment-tone ${toneClass}">${t('components.insights.overall', { tone: toneLabel })}</div>
      </div>
    `;
  }

  private renderConvergenceZones(): string {
    if (this.lastConvergenceZones.length === 0) {
      return '';
    }

    const zonesHtml = this.lastConvergenceZones.slice(0, 3).map(zone => {
      const signalIcons: Record<string, string> = {
        internet_outage: '🌐',
        military_flight: '✈️',
        military_vessel: '🚢',
        protest: '🪧',
        ais_disruption: '⚓',
      };

      const icons = zone.signalTypes.map(t => signalIcons[t] || '📍').join('');

      return `
        <div class="convergence-zone">
          <div class="convergence-region">${icons} ${escapeHtml(zone.region)}</div>
          <div class="convergence-description">${escapeHtml(zone.description)}</div>
          <div class="convergence-stats">${t('components.insights.signalTypesEvents', { types: zone.signalTypes.length, events: zone.totalSignals })}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="insights-section insights-convergence">
        <div class="insights-section-title">📍 ${t('components.insights.geographicConvergence')}</div>
        ${zonesHtml}
      </div>
    `;
  }

  private renderFocalPoints(): string {
    // Show focal points with news+signals correlations, or those with active strikes
    const correlatedFPs = this.lastFocalPoints.filter(
      fp => (fp.newsMentions > 0 && fp.signalCount > 0) ||
            fp.signalTypes.includes('active_strike')
    ).slice(0, 5);

    if (correlatedFPs.length === 0) {
      return '';
    }

    const signalIcons: Record<string, string> = {
      internet_outage: '🌐',
      military_flight: '✈️',
      military_vessel: '⚓',
      protest: '📢',
      ais_disruption: '🚢',
      active_strike: '💥',
    };

    const focalPointsHtml = correlatedFPs.map(fp => {
      const urgencyClass = fp.urgency;
      const icons = fp.signalTypes.map(t => signalIcons[t] || '').join(' ');
      const topHeadline = fp.topHeadlines[0];
      const headlineText = topHeadline?.title?.slice(0, 60) || '';
      const headlineUrl = sanitizeUrl(topHeadline?.url || '');

      return `
        <div class="focal-point ${urgencyClass}">
          <div class="focal-point-header">
            <span class="focal-point-name">${escapeHtml(fp.displayName)}</span>
            <span class="focal-point-urgency ${urgencyClass}">${fp.urgency.toUpperCase()}</span>
          </div>
          <div class="focal-point-signals">${icons}</div>
          <div class="focal-point-stats">
            ${t('components.insights.newsSignals', { news: fp.newsMentions, signals: fp.signalCount })}
          </div>
          ${headlineText && headlineUrl ? `<a href="${headlineUrl}" target="_blank" rel="noopener" class="focal-point-headline">"${escapeHtml(headlineText)}..."</a>` : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="insights-section insights-focal">
        <div class="insights-section-title">🎯 ${t('components.insights.focalPoints')}</div>
        ${focalPointsHtml}
      </div>
    `;
  }

}
