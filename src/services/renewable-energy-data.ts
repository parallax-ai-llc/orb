/** Share of electricity from renewables, World Bank indicator EG.ELC.RNEW.ZS (CC BY 4.0). */

import { createCircuitBreaker } from '@/utils';
import { toApiUrl } from '@/services/runtime';

// ---- Types ----

export interface RegionRenewableData {
  code: string;       // World Bank region code (e.g., "1W", "EAS")
  name: string;       // Human-readable name (e.g., "World", "East Asia & Pacific")
  percentage: number;  // Latest renewable electricity % value
  year: number;       // Year of latest data point
}

export interface RenewableEnergyData {
  globalPercentage: number;          // Latest global renewable electricity %
  globalYear: number;                // Year of latest global data
  historicalData: Array<{ year: number; value: number }>;  // Global time-series
  regions: RegionRenewableData[];    // Regional breakdown
}

// ---- Default / Empty ----

const EMPTY: RenewableEnergyData = { globalPercentage: 0, globalYear: 0, historicalData: [], regions: [] };

// ---- Circuit Breaker (persistent cache for instant reload) ----

const renewableBreaker = createCircuitBreaker<RenewableEnergyData>({
  name: 'Renewable Energy',
  cacheTtlMs: 60 * 60 * 1000, // 1h — World Bank data changes yearly
  persistCache: true,
});

// ---- Data Fetching (from Railway seed via bootstrap) ----

async function fetchRenewableEnergyDataFresh(): Promise<RenewableEnergyData> {
  const resp = await fetch(toApiUrl('/api/bootstrap?keys=renewableEnergy'), { signal: AbortSignal.timeout(30_000) });
  if (!resp.ok) throw new Error(`renewable energy HTTP ${resp.status}`);
  const { data } = (await resp.json()) as { data: { renewableEnergy?: RenewableEnergyData } };
  if (!data.renewableEnergy?.historicalData?.length) throw new Error('no renewable energy data');
  return data.renewableEnergy;
}

/**
 * Fetch renewable energy data with persistent caching.
 * Returns instantly from IndexedDB cache on subsequent loads.
 */
export async function fetchRenewableEnergyData(): Promise<RenewableEnergyData> {
  return renewableBreaker.execute(() => fetchRenewableEnergyDataFresh(), EMPTY);
}
