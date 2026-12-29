import NAMES from '../../shared/country-names.json';
import BBOXES from '../../shared/country-bboxes.json';

const BY_NAME = NAMES as Record<string, string>;
const BY_CODE = BBOXES as unknown as Record<string, [number, number, number, number]>;

const LONGEST_FIRST = Object.keys(BY_NAME).filter((n) => n.length > 3).sort((a, b) => b.length - a.length);

/** ISO 3166-1 alpha-2 code of a country name, or of the first country named in a phrase. */
export function countryCode(text: string): string {
  const lower = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!lower) return '';
  if (BY_NAME[lower]) return BY_NAME[lower]!;
  const name = LONGEST_FIRST.find((n) => new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(lower));
  return name ? BY_NAME[name]! : '';
}

/** Middle of the country's bounding box (south, west, north, east). */
export function countryCenter(code: string): { lat: number; lon: number } | null {
  const box = BY_CODE[code];
  return box ? { lat: (box[0] + box[2]) / 2, lon: (box[1] + box[3]) / 2 } : null;
}
