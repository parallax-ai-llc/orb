// boundary-ignore: AppContext is an aggregate type that lives in app/ by design
import type { AppContext } from '@/app/app-context';
import type { DomainAdapter, SignalEvidence } from '../types';

const WEIGHTS: Record<string, number> = {
  sanctions_news: 1,
};

const SANCTIONS_KEYWORDS = /\b(sanction|tariff|embargo|trade\s+war|ban|restrict|block|seize|freeze\s+assets|export\s+control|blacklist|decouple|decoupl|subsid|dumping|countervail|quota|levy|excise|retaliat|currency\s+manipulat|capital\s+controls|swift|cbdc|petrodollar|de-?dollar|opec|cartel|price\s+cap|oil|crude|commodity|shortage|stockpile|strategic\s+reserve|supply\s+chain|rare\s+earth|chip\s+ban|semiconductor|economic\s+warfare|financial\s+weapon)\b/i;

export const economicAdapter: DomainAdapter = {
  domain: 'economic',
  label: 'Economic Warfare',
  clusterMode: 'entity',
  spatialRadius: 0,
  timeWindow: 24,
  threshold: 20,
  weights: WEIGHTS,

  collectSignals(ctx: AppContext): SignalEvidence[] {
    const signals: SignalEvidence[] = [];
    const now = Date.now();
    const windowMs = 24 * 60 * 60 * 1000;

    // Sanctions/trade news clusters
    const clusters = ctx.latestClusters ?? [];
    for (const c of clusters) {
      const age = now - (c.lastUpdated.getTime());
      if (age > windowMs) continue;
      if (!SANCTIONS_KEYWORDS.test(c.primaryTitle)) continue;

      const severity = c.threat?.level === 'critical' ? 85
        : c.threat?.level === 'high' ? 70
        : 50;

      signals.push({
        type: 'sanctions_news',
        source: 'analysis-core',
        severity,
        timestamp: c.lastUpdated.getTime(),
        label: c.primaryTitle,
        rawData: c,
      });
    }

    return signals;
  },

  generateTitle(cluster: SignalEvidence[], context?: { entityKey?: string; country?: string }): string {
    const entity = context?.entityKey;
    if (cluster.some(s => s.type === 'sanctions_news')) {
      const qualifier = extractMentionedEntities(cluster.map(s => s.label)) || displayEntity(entity);
      return qualifier ? `${qualifier} sanctions activity` : 'Sanctions activity';
    }
    const fallbackName = displayEntity(entity);
    return fallbackName ? `Economic convergence: ${fallbackName}` : 'Economic convergence detected';
  },
};

const KNOWN_ENTITIES = /\b(Iran|Russia|China|North Korea|Venezuela|Cuba|Syria|Myanmar|Belarus|Turkey|Saudi|OPEC|EU|USA?|United States|India)\b(?![A-Za-z])/i;

function extractMentionedEntities(labels: string[]): string {
  for (const label of labels) {
    const match = KNOWN_ENTITIES.exec(label);
    if (match) return match[1]!;
  }
  return '';
}

const GENERIC_ENTITY_KEYS = new Set([
  'sanctions', 'trade', 'tariff', 'commodity', 'currency', 'energy',
  'embargo', 'semiconductor', 'crypto', 'inflation',
]);

function displayEntity(key?: string): string {
  if (!key) return '';
  if (GENERIC_ENTITY_KEYS.has(key)) return '';
  return key.charAt(0).toUpperCase() + key.slice(1);
}
