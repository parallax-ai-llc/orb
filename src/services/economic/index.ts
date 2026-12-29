/** Economic reference data served by the RPC layer: World Bank, IMF, US Treasury and ECB. */
import { getRpcBaseUrl } from '@/services/rpc-client';
import {
  EconomicServiceClient,
  type EcbFxRate,
  type GetNationalDebtResponse,
  type NationalDebtEntry,
} from '@/generated/client/worldmonitor/economic/v1/service_client';
import { createCircuitBreaker } from '@/utils';
import { toApiUrl } from '@/services/runtime';

export type { EcbFxRate, NationalDebtEntry };

const client = new EconomicServiceClient(getRpcBaseUrl(), { fetch: (...args) => globalThis.fetch(...args) });

export interface TechReadinessScore {
  country: string;
  countryName: string;
  score: number;
  rank: number;
  components: {
    internet: number | null;
    mobile: number | null;
    broadband: number | null;
    rdSpend: number | null;
  };
}

/** Throws when the request fails, so callers can tell a failure from an empty list. */
export async function getTechReadinessRankings(): Promise<TechReadinessScore[]> {
  const response = await fetch(toApiUrl('/api/bootstrap?keys=techReadiness'), { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`tech-readiness bootstrap HTTP ${response.status}`);
  const { data } = (await response.json()) as { data: { techReadiness?: TechReadinessScore[] } };
  return data.techReadiness ?? [];
}

const nationalDebtBreaker = createCircuitBreaker<GetNationalDebtResponse>({ name: 'National Debt', cacheTtlMs: 6 * 60 * 60 * 1000 });

export async function getNationalDebtData(): Promise<GetNationalDebtResponse> {
  return nationalDebtBreaker.execute(
    () => client.getNationalDebt({}, { signal: AbortSignal.timeout(35_000) }),
    { entries: [], seededAt: '', unavailable: true },
    { shouldCache: (r) => r.entries.length > 0 },
  );
}

export async function getEcbFxRates(): Promise<EcbFxRate[]> {
  const response = await client.getEcbFxRates({}, { signal: AbortSignal.timeout(25_000) });
  return response.unavailable ? [] : response.rates;
}
