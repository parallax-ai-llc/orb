const USER_AGENT = 'Mozilla/5.0 (compatible; Orb/1.0)';

export async function fetchOk(url: string, accept: string, timeoutMs = 20_000): Promise<Response> {
  const response = await fetch(url, {
    // Digitraffic answers 406 without gzip, and workerd does not ask for it by itself.
    headers: { Accept: accept, 'Accept-Encoding': 'gzip', 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`${new URL(url).hostname} HTTP ${response.status}`);
  return response;
}

export async function fetchJson<T>(url: string, timeoutMs?: number): Promise<T> {
  return (await fetchOk(url, 'application/json', timeoutMs)).json() as Promise<T>;
}

export async function fetchText(url: string, timeoutMs?: number): Promise<string> {
  return (await fetchOk(url, '*/*', timeoutMs)).text();
}

/** For hosts that now and then leave a request hanging: short timeout, then ask again. */
export async function withRetry<T>(run: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await run();
    } catch (error) {
      if (i >= attempts) throw error;
    }
  }
}

/** RFC 4180 rows. Handles quoted fields with commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export function csvRecords(text: string): Array<Record<string, string>> {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!header) return [];
  return rows
    .filter((r) => r.length >= header.length)
    .map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

export function xmlText(source: string, tag: string): string {
  const match = source.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`));
  return match ? match[1]!.replace(/<!\[CDATA\[|\]\]>/g, '').trim() : '';
}

export function xmlBlocks(source: string, tag: string): string[] {
  return [...source.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]!);
}

export function round(value: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
