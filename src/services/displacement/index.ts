import { getRpcBaseUrl } from '@/services/rpc-client';
import {
  DisplacementServiceClient,
  type GetDisplacementSummaryResponse as ProtoResponse,
  type CountryDisplacement as ProtoCountry,
  type DisplacementFlow as ProtoFlow,
} from '@/generated/client/worldmonitor/displacement/v1/service_client';
import { createCircuitBreaker } from '@/utils';

// ─── Consumer-friendly types (matching legacy shape exactly) ───

export interface DisplacementFlow {
  originCode: string;
  originName: string;
  asylumCode: string;
  asylumName: string;
  refugees: number;        // number, NOT string
  originLat?: number;      // flat, NOT GeoCoordinates
  originLon?: number;
  asylumLat?: number;
  asylumLon?: number;
}

export interface CountryDisplacement {
  code: string;
  name: string;
  refugees: number;
  asylumSeekers: number;
  idps: number;
  stateless: number;
  totalDisplaced: number;
  hostRefugees: number;
  hostAsylumSeekers: number;
  hostTotal: number;
  lat?: number;
  lon?: number;
}

export interface UnhcrSummary {
  year: number;
  globalTotals: {
    refugees: number;
    asylumSeekers: number;
    idps: number;
    stateless: number;
    total: number;
  };
  countries: CountryDisplacement[];
  topFlows: DisplacementFlow[];
}

export interface UnhcrFetchResult {
  ok: boolean;
  data: UnhcrSummary;
  cachedAt?: string;
}

// ─── Internal: proto -> legacy mapping ───

const emptyResult: UnhcrSummary = {
  year: new Date().getFullYear(),
  globalTotals: { refugees: 0, asylumSeekers: 0, idps: 0, stateless: 0, total: 0 },
  countries: [],
  topFlows: [],
};

function toDisplaySummary(proto: ProtoResponse): UnhcrSummary {
  const s = proto.summary;
  if (!s) return { ...emptyResult, globalTotals: { ...emptyResult.globalTotals } };

  const gt = s.globalTotals || { refugees: 0, asylumSeekers: 0, idps: 0, stateless: 0, total: 0 };
  return {
    year: s.year || new Date().getFullYear(),
    globalTotals: {
      refugees: Number(gt.refugees || 0),
      asylumSeekers: Number(gt.asylumSeekers || 0),
      idps: Number(gt.idps || 0),
      stateless: Number(gt.stateless || 0),
      total: Number(gt.total || 0),
    },
    countries: (s.countries || []).map(toDisplayCountry),
    topFlows: (s.topFlows || []).map(toDisplayFlow),
  };
}

function toDisplayCountry(proto: ProtoCountry): CountryDisplacement {
  return {
    code: proto.code || '',
    name: proto.name || '',
    refugees: Number(proto.refugees || 0),
    asylumSeekers: Number(proto.asylumSeekers || 0),
    idps: Number(proto.idps || 0),
    stateless: Number(proto.stateless || 0),
    totalDisplaced: Number(proto.totalDisplaced || 0),
    hostRefugees: Number(proto.hostRefugees || 0),
    hostAsylumSeekers: Number(proto.hostAsylumSeekers || 0),
    hostTotal: Number(proto.hostTotal || 0),
    lat: proto.location?.latitude,
    lon: proto.location?.longitude,
  };
}

function toDisplayFlow(proto: ProtoFlow): DisplacementFlow {
  return {
    originCode: proto.originCode || '',
    originName: proto.originName || '',
    asylumCode: proto.asylumCode || '',
    asylumName: proto.asylumName || '',
    refugees: Number(proto.refugees || 0),
    originLat: proto.originLocation?.latitude,
    originLon: proto.originLocation?.longitude,
    asylumLat: proto.asylumLocation?.latitude,
    asylumLon: proto.asylumLocation?.longitude,
  };
}

// ─── Client + circuit breaker ───

const client = new DisplacementServiceClient(getRpcBaseUrl(), { fetch: (...args) => globalThis.fetch(...args) });

const breaker = createCircuitBreaker<UnhcrSummary>({
  name: 'UNHCR Displacement',
  cacheTtlMs: 10 * 60 * 1000,
  persistCache: true,
});

// ─── Main fetch (public API) ───

export async function fetchUnhcrPopulation(): Promise<UnhcrFetchResult> {
  const data = await breaker.execute(async () => {
    const response = await client.getDisplacementSummary({
      year: 0,          // 0 = handler uses year fallback
      countryLimit: 0,  // 0 = all countries
      flowLimit: 50,    // top 50 flows (matching legacy)
    });
    return toDisplaySummary(response);
  }, emptyResult, { shouldCache: (r) => r.countries.length > 0 });

  return {
    ok: data !== emptyResult && data.countries.length > 0,
    data,
  };
}

export function formatPopulation(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}
