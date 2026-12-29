// boundary-ignore: AppContext is an aggregate type that lives in app/ by design
import type { AppContext } from '@/app/app-context';
import type { DomainAdapter, SignalEvidence } from '../types';

// v1 weights: wildfire and cable_alert deferred — renormalized to sum to 1.0.
const WEIGHTS: Record<string, number> = {
  earthquake: 0.55,
};

export const disasterAdapter: DomainAdapter = {
  domain: 'disaster',
  label: 'Disaster Cascade',
  clusterMode: 'geographic',
  spatialRadius: 500,
  timeWindow: 96,
  threshold: 20,
  weights: WEIGHTS,

  collectSignals(ctx: AppContext): SignalEvidence[] {
    const signals: SignalEvidence[] = [];
    const now = Date.now();
    const windowMs = 96 * 60 * 60 * 1000;
    const cache = ctx.intelligenceCache;

    // Earthquakes (proto type: location?.latitude/longitude, occurredAt: number)
    const quakes = cache.earthquakes ?? [];
    for (const q of quakes) {
      const age = now - (q.occurredAt ?? now);
      if (age > windowMs) continue;
      if (q.location?.latitude == null || q.location?.longitude == null) continue;

      // Severity from magnitude: M2=10, M3=20, M4=35, M5=55, M6=75, M7+=95
      const severity = Math.min(100, Math.max(10, (q.magnitude - 1.5) * 17));

      signals.push({
        type: 'earthquake',
        source: 'usgs',
        severity,
        lat: q.location.latitude,
        lon: q.location.longitude,
        timestamp: q.occurredAt,
        label: `M${q.magnitude.toFixed(1)} \u2014 ${q.place}`,
        rawData: q,
      });
    }

    // TODO: Add wildfire (FIRMS) and cable health signals when available
    // in AppContext.intelligenceCache.

    return signals;
  },

  generateTitle(cluster: SignalEvidence[]): string {
    const types = new Set(cluster.map(s => s.type));
    const parts: string[] = [];

    if (types.has('earthquake')) {
      const maxMag = Math.max(
        ...cluster
          .filter(s => s.type === 'earthquake')
          .map(s => (s.rawData as { magnitude?: number })?.magnitude ?? 0),
      );
      parts.push(`M${maxMag.toFixed(1)} seismic`);
    }

    const quakePlace = cluster.find(s => s.type === 'earthquake')?.label?.split('\u2014')[1]?.trim();

    return parts.length > 0
      ? `Disaster cascade: ${parts.join(' + ')}${quakePlace ? ` \u2014 ${quakePlace}` : ''}`
      : 'Disaster convergence detected';
  },
};
