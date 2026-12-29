import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { MilitaryFlight } from '../../../src/generated/server/worldmonitor/military/v1/service_server';
import { classifyAircraft, theaterPosture, unzipFirst } from '../conflict';
import { countryCode } from '../countries';
import { classifyAnomaly } from '../hazards';
import { csvRecords, parseCsv, withRetry } from '../http';
import { panInsights, type PanArticle } from '../pan';

describe('csv', () => {
  it('keeps commas, quotes and line breaks inside quoted fields', () => {
    expect(parseCsv('a,b\r\n"x, ""y""","line 1\nline 2"\n')).toEqual([['a', 'b'], ['x, "y"', 'line 1\nline 2']]);
  });
  it('names columns from the header', () => {
    expect(csvRecords('id,name\n1,Kyiv\n')).toEqual([{ id: '1', name: 'Kyiv' }]);
  });
});

describe('unzipFirst', () => {
  const zip = (body: Buffer, method: number, name = 'a.csv') => {
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(method, 8);
    head.writeUInt32LE(body.length, 18);
    head.writeUInt16LE(name.length, 26);
    const file = Buffer.concat([head, Buffer.from(name), body, Buffer.from('trailing directory')]);
    return file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer;
  };
  it('reads stored and deflated entries', async () => {
    expect(await unzipFirst(zip(Buffer.from('plain'), 0))).toBe('plain');
    expect(await unzipFirst(zip(deflateRawSync('packed'), 8))).toBe('packed');
  });
  it('rejects anything else', async () => {
    await expect(unzipFirst(new TextEncoder().encode('<html>not a zip at all, long enough</html>').buffer as ArrayBuffer)).rejects.toThrow('ZIP');
  });
});

describe('classification', () => {
  it('maps ICAO types to aircraft roles', () => {
    expect(classifyAircraft('K35R')).toBe('MILITARY_AIRCRAFT_TYPE_TANKER');
    expect(classifyAircraft('C17')).toBe('MILITARY_AIRCRAFT_TYPE_TRANSPORT');
    expect(classifyAircraft(undefined)).toBe('MILITARY_AIRCRAFT_TYPE_UNKNOWN');
  });
  it('calls near-normal weather normal', () => {
    expect(classifyAnomaly(0.2, 0).severity).toBe('ANOMALY_SEVERITY_NORMAL');
    expect(classifyAnomaly(6, 0).severity).not.toBe('ANOMALY_SEVERITY_NORMAL');
  });
  it('resolves country names', () => {
    expect(countryCode('Ukraine')).toBe('UA');
    expect(countryCode('nowhere in particular')).toBe('');
  });
});

describe('theaterPosture', () => {
  const flight = (latitude: number, longitude: number) =>
    ({ location: { latitude, longitude }, aircraftType: 'MILITARY_AIRCRAFT_TYPE_FIGHTER' }) as MilitaryFlight;
  it('counts only flights inside the theater', () => {
    const { theaters } = theaterPosture([flight(38, 128), flight(38, 127), flight(0, 0)]);
    expect(theaters.find((t) => t.theater === 'korea-theater')?.activeFlights).toBe(2);
  });
  it('is critical with many flights', () => {
    const { theaters } = theaterPosture(Array.from({ length: 200 }, () => flight(38, 128)));
    expect(theaters.find((t) => t.theater === 'korea-theater')?.postureLevel).toBe('critical');
  });
});

describe('panInsights', () => {
  const article = (slug: string, category: string): PanArticle => ({
    slug, title: slug, summary: `${slug} summary`, url: `https://pan.parallax.kr/article/${slug}`, category,
    countries: [], leans: null, breaking: false, publishedAt: new Date().toISOString(),
  });
  const items = ['war', 'energy', 'technology'].flatMap((c) => Array.from({ length: 6 }, (_, i) => article(`${c}-${i}`, c)));
  it('leads with the subject of the dashboard', () => {
    expect(panInsights({ items }).worldBrief).toMatch(/^war/);
    expect(panInsights({ items }, 'energy').worldBrief).toMatch(/^energy/);
  });
});

describe('withRetry', () => {
  it('asks again, then gives the last error', async () => {
    let calls = 0;
    await expect(withRetry(async () => { calls++; throw new Error('down'); }, 3)).rejects.toThrow('down');
    expect(calls).toBe(3);
  });
});
