/** Crypto prices, rates, currencies, positioning, public debt and World Bank indicators. */
import type { EuYieldCurveData, FredSeries, NationalDebtEntry } from '../../src/generated/server/worldmonitor/economic/v1/service_server';
import type { CryptoQuote, CryptoSector, ListStablecoinMarketsResponse } from '../../src/generated/server/worldmonitor/market/v1/service_server';
import CRYPTO from '../../shared/crypto.json';
import SECTORS from '../../shared/crypto-sectors.json';
import STABLECOINS from '../../shared/stablecoins.json';
import DEFI from '../../shared/defi-tokens.json';
import AI from '../../shared/ai-tokens.json';
import OTHER from '../../shared/other-tokens.json';
import ISO3 from '../../shared/iso3-to-iso2.json';
import { fetchJson, fetchText, parseCsv, round, withRetry, xmlBlocks, xmlText } from './http';

// ---- CoinGecko: one request covers every crypto panel ----

interface CoinGeckoMarket {
  id: string; symbol: string; name: string; image: string; current_price: number | null;
  market_cap: number | null; total_volume: number | null; price_change_percentage_24h: number | null;
  price_change_percentage_7d_in_currency?: number | null; sparkline_in_7d?: { price: number[] };
}

const TOKEN_LISTS = { crypto: CRYPTO, defi: DEFI, ai: AI, other: OTHER } as Record<string, { ids: string[]; meta: Record<string, { name: string; symbol: string }> }>;

export interface CryptoBook { coins: CoinGeckoMarket[] }

export async function cryptoBook(): Promise<CryptoBook> {
  const ids = new Set([
    ...Object.values(TOKEN_LISTS).flatMap((l) => l.ids),
    ...SECTORS.sectors.flatMap((s) => s.tokens),
    ...STABLECOINS.ids,
  ]);
  // A free Demo key raises the limit from about 5 to 100 requests a minute.
  const key = process.env.COINGECKO_API_KEY;
  const url = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&per_page=250&sparkline=true&price_change_percentage=7d'
    + `&ids=${[...ids].join(',')}${key ? `&x_cg_demo_api_key=${encodeURIComponent(key)}` : ''}`;
  const coins = await fetchJson<CoinGeckoMarket[]>(url);
  if (!Array.isArray(coins) || coins.length === 0) throw new Error('CoinGecko returned no coins');
  return {
    coins: coins.map((c) => ({
      ...c,
      // 168 hourly points are more than a sparkline can show.
      sparkline_in_7d: { price: (c.sparkline_in_7d?.price ?? []).filter((_, i) => i % 6 === 0) },
    })),
  };
}

export function cryptoQuotes({ coins }: CryptoBook): { quotes: CryptoQuote[] } {
  return {
    quotes: CRYPTO.ids.flatMap((id) => {
      const c = coins.find((x) => x.id === id);
      const meta = (CRYPTO.meta as Record<string, { name: string; symbol: string }>)[id];
      if (!c?.current_price || !meta) return [];
      return [{
        name: meta.name, symbol: meta.symbol, price: c.current_price,
        change: c.price_change_percentage_24h ?? 0,
        change7d: c.price_change_percentage_7d_in_currency ?? 0,
        sparkline: c.sparkline_in_7d?.price ?? [],
      }];
    }),
  };
}

export function tokenList(name: 'defi' | 'ai' | 'other', { coins }: CryptoBook) {
  const list = TOKEN_LISTS[name]!;
  return {
    tokens: list.ids.flatMap((id) => {
      const c = coins.find((x) => x.id === id);
      if (!c?.current_price) return [];
      return [{
        name: list.meta[id]?.name ?? c.name,
        symbol: list.meta[id]?.symbol ?? c.symbol.toUpperCase(),
        price: c.current_price,
        change24h: c.price_change_percentage_24h ?? 0,
        change7d: c.price_change_percentage_7d_in_currency ?? 0,
      }];
    }),
  };
}

export function cryptoSectors({ coins }: CryptoBook): { sectors: CryptoSector[] } {
  return {
    sectors: SECTORS.sectors.flatMap(({ id, name, tokens }) => {
      const changes = tokens.flatMap((t) => coins.find((c) => c.id === t)?.price_change_percentage_24h ?? []);
      return changes.length ? [{ id, name, change: round(changes.reduce((s, v) => s + v, 0) / changes.length, 2) }] : [];
    }),
  };
}

export function stablecoinMarkets({ coins }: CryptoBook): ListStablecoinMarketsResponse {
  const stablecoins = STABLECOINS.ids.flatMap((id) => {
    const c = coins.find((x) => x.id === id);
    if (!c?.current_price) return [];
    const deviation = Math.abs(c.current_price - 1);
    return [{
      id, symbol: c.symbol.toUpperCase(), name: c.name, price: c.current_price,
      deviation: round(deviation * 100, 3),
      pegStatus: deviation <= 0.005 ? 'ON PEG' : deviation <= 0.01 ? 'SLIGHT DEPEG' : 'DEPEGGED',
      marketCap: c.market_cap ?? 0, volume24h: c.total_volume ?? 0,
      change24h: c.price_change_percentage_24h ?? 0, change7d: c.price_change_percentage_7d_in_currency ?? 0,
      image: c.image,
    }];
  });
  const depeggedCount = stablecoins.filter((c) => c.pegStatus === 'DEPEGGED').length;
  return {
    timestamp: new Date().toISOString(),
    summary: {
      totalMarketCap: stablecoins.reduce((s, c) => s + c.marketCap, 0),
      totalVolume24h: stablecoins.reduce((s, c) => s + c.volume24h, 0),
      coinCount: stablecoins.length,
      depeggedCount,
      healthStatus: depeggedCount === 0 ? 'HEALTHY' : depeggedCount === 1 ? 'CAUTION' : 'WARNING',
    },
    stablecoins,
  };
}

// ---- US Treasury par yield curve ----

const TREASURY_TENORS: Record<string, string> = {
  DGS1MO: 'BC_1MONTH', DGS3MO: 'BC_3MONTH', DGS6MO: 'BC_6MONTH', DGS1: 'BC_1YEAR', DGS2: 'BC_2YEAR',
  DGS5: 'BC_5YEAR', DGS10: 'BC_10YEAR', DGS30: 'BC_30YEAR',
};
export const TREASURY_SERIES = Object.keys(TREASURY_TENORS);

export type TreasuryBook = Record<string, FredSeries>;

export async function treasuryCurve(): Promise<TreasuryBook> {
  const now = new Date();
  const month = (back: number) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  const files = await Promise.all([1, 0].map((back) => fetchText(
    'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve'
    + `&field_tdr_date_value_month=${month(back)}`,
  )));
  const days = files.flatMap((xml) => xmlBlocks(xml, 'm:properties'));
  if (days.length === 0) throw new Error('Treasury returned no yield curve');
  return Object.fromEntries(Object.entries(TREASURY_TENORS).map(([id, field]) => [id, {
    seriesId: id,
    title: `US Treasury par yield, ${field.slice(3).toLowerCase()}`,
    units: 'Percent',
    frequency: 'Daily',
    observations: days.flatMap((day) => {
      const value = xmlText(day, `d:${field}`);
      return value ? [{ date: xmlText(day, 'd:NEW_DATE').slice(0, 10), value: Number(value) }] : [];
    }),
  }]));
}

// ---- ECB: AAA euro area yield curve and reference exchange rates ----

const ECB_TENORS = ['1Y', '2Y', '5Y', '10Y', '20Y', '30Y'];

export async function euYieldCurve(): Promise<EuYieldCurveData> {
  // One slow request: the ECB answers this dataset in about ten seconds and
  // much later when several requests arrive together.
  const csv = await withRetry(() => fetchText(
    `https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.${ECB_TENORS.map((t) => `SR_${t}`).join('+')}?lastNObservations=1&detail=dataonly&format=csvdata`,
    25_000,
  ), 2);
  const [head = [], ...rows] = parseCsv(csv);
  const at = (row: string[], name: string) => row[head.indexOf(name)] ?? '';
  const points = ECB_TENORS.flatMap((tenor) => {
    const row = rows.find((r) => at(r, 'DATA_TYPE_FM') === `SR_${tenor}`);
    const value = Number(row && at(row, 'OBS_VALUE'));
    return row && at(row, 'OBS_VALUE') && Number.isFinite(value) ? [{ tenor, value: round(value, 3), date: at(row, 'TIME_PERIOD') }] : [];
  });
  if (points.length < 3) throw new Error('ECB answered for too few tenors');
  return {
    date: points[0]!.date,
    rates: Object.fromEntries(points.map((p) => [p.tenor, p.value])),
    source: 'ECB',
    updatedAt: new Date().toISOString(),
  };
}

export async function ecbFxRates() {
  const xml = await fetchText('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml');
  const days = [...xml.matchAll(/<Cube time="([\d-]+)">([\s\S]*?)<\/Cube>\s*(?=<Cube time|<\/Cube>)/g)].slice(0, 2).map((m) => ({
    date: m[1]!,
    rates: Object.fromEntries([...m[2]!.matchAll(/currency="([A-Z]{3})" rate="([\d.]+)"/g)].map((r) => [r[1]!, Number(r[2])])),
  }));
  const [today, before] = days;
  if (!today || Object.keys(today.rates).length === 0) throw new Error('ECB returned no exchange rates');
  return {
    rates: Object.fromEntries(Object.entries(today.rates).map(([currency, rate]) => [`EUR${currency}`, {
      rate,
      date: today.date,
      change1d: before?.rates[currency] ? round(((rate - before.rates[currency]!) / before.rates[currency]!) * 100, 3) : 0,
    }])),
    updatedAt: today.date,
    seededAt: Date.now(),
  };
}

// ---- CFTC Commitments of Traders (public domain) ----

const COT_FINANCIAL: Array<[name: string, code: string, contract: string]> = [
  ['S&P 500 E-Mini', 'ES', '13874A'], ['Nasdaq 100 E-Mini', 'NQ', '209742'], ['10-Year T-Note', 'ZN', '043602'],
  ['2-Year T-Note', 'ZT', '042601'], ['EUR/USD', 'EC', '099741'], ['USD/JPY', 'JY', '097741'],
];
const COT_COMMODITY: Array<[name: string, code: string, contract: string]> = [
  ['Gold', 'GC', '088691'], ['Silver', 'SI', '084691'], ['Crude Oil (WTI)', 'CL', '067651'],
];

async function cftcRows(dataset: string, contracts: string[]): Promise<Array<Record<string, string>>> {
  const since = new Date(Date.now() - 28 * 86_400_000).toISOString().slice(0, 10);
  const query = new URLSearchParams({
    $limit: '100',
    $order: 'report_date_as_yyyy_mm_dd DESC',
    $where: `cftc_contract_market_code in(${contracts.map((c) => `'${c}'`).join(',')}) AND report_date_as_yyyy_mm_dd > '${since}'`,
  });
  return fetchJson(`https://publicreporting.cftc.gov/resource/${dataset}.json?${query}`);
}

export async function cotPositioning() {
  const [financial, commodity] = await Promise.all([
    cftcRows('gpe5-46if', COT_FINANCIAL.map((i) => i[2])),
    cftcRows('72hh-3qpy', COT_COMMODITY.map((i) => i[2])),
  ]);
  const n = (v: string | undefined) => Number(v) || 0;
  const instrument = ([name, code, contract]: [string, string, string], rows: Array<Record<string, string>>, isFinancial: boolean) => {
    const row = rows.find((r) => r.cftc_contract_market_code?.trim() === contract);
    if (!row) return [];
    const long = n(isFinancial ? row.asset_mgr_positions_long : row.m_money_positions_long_all);
    const short = n(isFinancial ? row.asset_mgr_positions_short : row.m_money_positions_short_all);
    return [{
      name, code,
      reportDate: (row.report_date_as_yyyy_mm_dd ?? '').slice(0, 10),
      assetManagerLong: long,
      assetManagerShort: short,
      leveragedFundsLong: n(row.lev_money_positions_long),
      leveragedFundsShort: n(row.lev_money_positions_short),
      dealerLong: n(isFinancial ? row.dealer_positions_long_all : row.swap_positions_long_all),
      dealerShort: n(isFinancial ? row.dealer_positions_short_all : row.swap__positions_short_all),
      netPct: round(((long - short) / Math.max(long + short, 1)) * 100, 2),
    }];
  };
  const instruments = [
    ...COT_FINANCIAL.flatMap((i) => instrument(i, financial, true)),
    ...COT_COMMODITY.flatMap((i) => instrument(i, commodity, false)),
  ];
  if (instruments.length === 0) throw new Error('CFTC returned no positions');
  return { instruments, reportDate: instruments[0]!.reportDate };
}

// ---- Government debt: IMF WEO, with the US figure from Treasury ----

type ImfSeries = Record<string, Record<string, number>>;

/** World Economic Outlook figures by indicator, country and year. */
async function worldEconomicOutlook(indicators: string[], from: number, to: number): Promise<Record<string, ImfSeries>> {
  const xml = await fetchText(
    `https://api.imf.org/external/sdmx/2.1/data/WEO/.${indicators.join('+')}.A?startPeriod=${from}&endPeriod=${to}`,
    30_000,
  );
  const book: Record<string, ImfSeries> = Object.fromEntries(indicators.map((i) => [i, {}]));
  for (const [, country, indicator, observations] of xml.matchAll(/<Series COUNTRY="(\w+)" INDICATOR="(\w+)"[^>]*>([\s\S]*?)<\/Series>/g)) {
    const years = [...observations!.matchAll(/TIME_PERIOD="(\d{4})" OBS_VALUE="([-\d.eE]+)"/g)].map((o) => [o[1]!, Number(o[2])]);
    if (book[indicator!]) book[indicator!]![country!] = Object.fromEntries(years);
  }
  return book;
}

export async function nationalDebt(): Promise<{ entries: NationalDebtEntry[]; seededAt: string }> {
  const year = new Date().getUTCFullYear();
  const [{ GGXWDG_NGDP: debt = {}, NGDPD: gdp = {}, GGXCNL_NGDP: balance = {} }, treasury] = await Promise.all([
    worldEconomicOutlook(['GGXWDG_NGDP', 'NGDPD', 'GGXCNL_NGDP'], year - 1, year),
    fetchJson<{ data: Array<{ tot_pub_debt_out_amt: string }> }>(
      'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=1',
    ).catch(() => null),
  ]);
  const usDebt = Number(treasury?.data[0]?.tot_pub_debt_out_amt);
  const entries = Object.entries(debt).flatMap(([iso3, series]) => {
    // The IMF mixes country groups into the list. Only real countries have an ISO code.
    const debtToGdp = series[year];
    const gdpUsd = gdp[iso3]?.[year];
    if (!(iso3 in ISO3) || !debtToGdp || !gdpUsd) return [];
    const previous = series[year - 1];
    const deficit = Math.max(0, -(balance[iso3]?.[year] ?? 0)) / 100 * gdpUsd;
    const isUs = iso3 === 'USA' && usDebt > 0;
    return [{
      iso3,
      debtUsd: isUs ? usDebt : (debtToGdp / 100) * gdpUsd,
      gdpUsd,
      debtToGdp,
      annualGrowth: previous ? round(((debtToGdp - previous) / previous) * 100, 2) : 0,
      perSecondRate: deficit / (365.25 * 86_400),
      perDayRate: deficit / 365.25,
      baselineTs: String(isUs ? Date.now() : Date.UTC(year, 0, 1)),
      source: isUs ? 'US Treasury Fiscal Data, IMF WEO' : `IMF WEO ${year}`,
    }];
  });
  if (entries.length < 50) throw new Error('IMF returned too few countries');
  entries.sort((a, b) => b.debtUsd - a.debtUsd);
  return { entries, seededAt: new Date().toISOString() };
}

// ---- FAO Food Price Index ----

export async function faoFoodPrices() {
  const page = await fetchText('https://www.fao.org/worldfoodsituation/foodpricesindex/en/');
  const link = page.match(/href="([^"]*food_price_indices_data[^"]*\.csv[^"]*)"/i)?.[1]?.replace(/&amp;/g, '&');
  if (!link) throw new Error('FAO page has no CSV link');
  const csv = await fetchText(new URL(link, 'https://www.fao.org').toString());
  const points = csv.split('\n').flatMap((line) => {
    const c = line.trim().split(',');
    const date = c[0]?.match(/^(\d{4})-(\d{2})/)?.[0];
    const v = c.slice(1, 7).map(Number);
    if (!date || v.length < 6 || v.some((x) => !Number.isFinite(x))) return [];
    return [{ date, ffpi: v[0]!, meat: v[1]!, dairy: v[2]!, cereals: v[3]!, oils: v[4]!, sugar: v[5]! }];
  }).slice(-13);
  const last = points[points.length - 1];
  if (!last) throw new Error('FAO CSV had no rows');
  const pct = (from: number | undefined) => (from ? round(((last.ffpi - from) / from) * 100, 2) : 0);
  return {
    points,
    fetchedAt: new Date().toISOString(),
    currentFfpi: last.ffpi,
    momPct: pct(points[points.length - 2]?.ffpi),
    yoyPct: pct(points[points.length - 13]?.ffpi),
  };
}

// ---- World Bank (CC BY 4.0) ----

interface WbRow { countryiso3code: string; country: { value: string }; date: string; value: number | null }

/** `range` is a World Bank time filter: `mrnev=1` is the latest value of each country. */
async function worldBank(indicator: string, countries: string, range: string): Promise<WbRow[]> {
  const url = `https://api.worldbank.org/v2/country/${countries}/indicator/${indicator}?format=json&per_page=1000&${range}`;
  const [, rows] = await withRetry(() => fetchJson<[unknown, WbRow[] | null]>(url, 8_000));
  return (rows ?? []).filter((r) => r.value != null && r.countryiso3code);
}

const READINESS: Array<[key: 'internet' | 'mobile' | 'broadband' | 'rdSpend', id: string, weight: number, max: number]> = [
  ['internet', 'IT.NET.USER.ZS', 30, 100], ['mobile', 'IT.CEL.SETS.P2', 15, 150],
  ['broadband', 'IT.NET.BBND.P2', 20, 50], ['rdSpend', 'GB.XPD.RSDV.GD.ZS', 35, 5],
];

export async function techReadiness() {
  const [members, ...series] = await Promise.all([
    withRetry(() => fetchJson<[unknown, Array<{ id: string; region: { id: string } }>]>('https://api.worldbank.org/v2/country?format=json&per_page=400', 8_000)),
    ...READINESS.map(([, id]) => worldBank(id, 'all', 'mrnev=1')),
  ]);
  // Regions and income groups carry the pseudo region "NA".
  const real = new Set(members[1].filter((c) => c.region.id !== 'NA').map((c) => c.id));
  const oldest = String(new Date().getUTCFullYear() - 8);
  const latest = series.map((rows) => new Map(rows.filter((r) => r.date >= oldest).map((r) => [r.countryiso3code, r])));
  const scores = [...real].flatMap((country) => {
    const rows = latest.map((m) => m.get(country));
    // Two of four indicators would let a single number decide the rank.
    if (rows.filter(Boolean).length < 3) return [];
    const values = rows.map((r, i) => (r ? Math.min(100, (r.value! / READINESS[i]![3]) * 100) : null));
    const weight = values.reduce<number>((s, v, i) => s + (v == null ? 0 : READINESS[i]![2]), 0);
    const score = values.reduce<number>((s, v, i) => s + (v ?? 0) * READINESS[i]![2], 0) / weight;
    return [{
      country,
      countryName: rows.find(Boolean)!.country.value,
      score: round(score),
      rank: 0,
      components: Object.fromEntries(READINESS.map(([key], i) => [key, values[i]])),
    }];
  }).sort((a, b) => b.score - a.score);
  if (scores.length === 0) throw new Error('World Bank returned no readiness data');
  return scores.map((s, i) => ({ ...s, rank: i + 1 }));
}

const RENEWABLE_REGIONS: Record<string, string> = {
  LCN: 'Latin America & Caribbean', SSF: 'Sub-Saharan Africa', ECS: 'Europe & Central Asia', SAS: 'South Asia',
  EAS: 'East Asia & Pacific', NAC: 'North America', MEA: 'Middle East & N. Africa',
};

export async function renewableElectricity() {
  const rows = await worldBank('EG.ELC.RNEW.ZS', ['1W', ...Object.keys(RENEWABLE_REGIONS)].join(';'), `date=1990:${new Date().getUTCFullYear()}`);
  const world = rows.filter((r) => r.countryiso3code === 'WLD').map((r) => ({ year: Number(r.date), value: round(r.value!) })).sort((a, b) => a.year - b.year);
  const last = world[world.length - 1];
  if (!last) throw new Error('World Bank returned no renewable share');
  return {
    globalPercentage: last.value,
    globalYear: last.year,
    historicalData: world,
    regions: Object.entries(RENEWABLE_REGIONS).flatMap(([code, name]) => {
      const row = rows.filter((r) => r.countryiso3code === code).sort((a, b) => b.date.localeCompare(a.date))[0];
      return row ? [{ code, name, percentage: round(row.value!), year: Number(row.date) }] : [];
    }).sort((a, b) => b.percentage - a.percentage),
  };
}

// ---- EIA weekly natural gas storage (public domain) ----

export async function naturalGasStorage(): Promise<unknown> {
  return JSON.parse((await fetchText('https://ir.eia.gov/ngs/wngsr.json')).replace(/^\uFEFF/, ''));
}
