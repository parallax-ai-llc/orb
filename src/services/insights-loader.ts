import { getHydratedData } from '@/services/bootstrap';
import { toApiUrl } from '@/services/runtime';
import { SITE_VARIANT } from '@/config/variant';

/** Bootstrap name of this dashboard's story selection. */
const INSIGHTS_KEY = SITE_VARIANT === 'full' ? 'insights' : `insights${SITE_VARIANT[0]!.toUpperCase()}${SITE_VARIANT.slice(1)}`;

export interface ServerInsightStory {
  primaryTitle: string;
  primarySource: string;
  primaryLink: string;
  pubDate: string;
  sourceCount: number;
  importanceScore: number;
  velocity: { level: string; sourcesPerHour: number };
  isAlert: boolean;
  category: string;
  threatLevel: string;
  countryCode: string | null;
}

export interface ServerInsights {
  worldBrief: string;
  briefProvider: string;
  status: 'ok' | 'degraded';
  topStories: ServerInsightStory[];
  generatedAt: string;
  clusterCount: number;
  multiSourceCount: number;
  fastMovingCount: number;
}

let cached: ServerInsights | null = null;
export const MAX_AGE_MS = 60 * 60 * 1000;

function isFresh(data: ServerInsights): boolean {
  const age = Date.now() - new Date(data.generatedAt).getTime();
  return age < MAX_AGE_MS;
}

function validateInsights(raw: unknown): ServerInsights | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as ServerInsights;
  if (!Array.isArray(data.topStories) || data.topStories.length === 0) return null;
  if (typeof data.generatedAt !== 'string') return null;
  if (!isFresh(data)) return null;
  return data;
}

export function getServerInsights(): ServerInsights | null {
  if (cached && isFresh(cached)) {
    return cached;
  }
  cached = null;

  const data = SITE_VARIANT === 'full' ? validateInsights(getHydratedData('insights')) : null;
  if (data) cached = data;
  return data;
}

/** Asks the server when the first-paint data had no usable copy. */
export async function fetchServerInsights(timeoutMs = 20_000): Promise<ServerInsights | null> {
  if (cached && isFresh(cached)) return cached;
  try {
    const resp = await fetch(toApiUrl(`/api/bootstrap?keys=${INSIGHTS_KEY}`), {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    const payload = (await resp.json()) as { data?: Record<string, unknown> };
    const data = validateInsights(payload.data?.[INSIGHTS_KEY]);
    if (data) cached = data;
    return data;
  } catch {
    return null;
  }
}
