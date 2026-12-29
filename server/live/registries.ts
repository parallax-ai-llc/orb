/** Hand-curated energy infrastructure lists from World Monitor (sources named in each file). */
import gas from '../../shared/pipelines-gas.json';
import oil from '../../shared/pipelines-oil.json';
import storage from '../../shared/storage-facilities.json';

interface Item { evidence?: { lastEvidenceUpdate?: string } }

/** The registries do not refresh themselves, so they carry the date of their newest evidence. */
function withDate<T extends object>(registry: T, items: Record<string, Item>): T & { updatedAt: string } {
  const updatedAt = Object.values(items).map((i) => i.evidence?.lastEvidenceUpdate ?? '').sort().pop() ?? '';
  return { ...registry, updatedAt };
}

export const gasPipelines = async () => withDate(gas, gas.pipelines);
export const oilPipelines = async () => withDate(oil, oil.pipelines);
export const storageFacilities = async () => withDate(storage, storage.facilities);
