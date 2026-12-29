/** Writes the daily data files to a folder: npx tsx scripts/update-daily-data.ts <folder> */
import { writeFileSync } from 'node:fs';
import { buildSecurityAdvisories } from '../server/live/advisories';
import { buildSanctionsPressure } from '../server/live/sanctions';

const folder = process.argv[2];
if (!folder) throw new Error('Usage: npx tsx scripts/update-daily-data.ts <folder>');

const files = { sanctions: buildSanctionsPressure, advisories: buildSecurityAdvisories };
// A source that fails keeps its previous file and marks the run as failed.
await Promise.all(Object.entries(files).map(async ([name, build]) => {
  try {
    writeFileSync(`${folder}/${name}.json`, `${JSON.stringify(await build(), null, 1)}\n`);
    console.log(`${name}: ok`);
  } catch (error) {
    console.error(`${name}: ${String(error)}`);
    process.exitCode = 1;
  }
}));
