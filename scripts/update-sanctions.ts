/** Writes the OFAC sanctions summary to a file: npx tsx scripts/update-sanctions.ts <file> */
import { writeFileSync } from 'node:fs';
import { buildSanctionsPressure } from '../server/live/sanctions';

const file = process.argv[2];
if (!file) throw new Error('Usage: npx tsx scripts/update-sanctions.ts <file>');
const data = await buildSanctionsPressure();
writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`);
console.log(`${data.totalCount} entries, ${data.countries.length} countries`);
