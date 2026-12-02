// Runs every test: `npm test`.
//   npm test              everything
//   npm test -- <word>    only tests whose file or name contains <word>, e.g. `npm test -- mascot`
//
// Every tests/*.test.mjs file exports `tests`: an array of [name, fn].
// (Browser tests, as in Plague IT, arrive with the playable day in Milestone 2.)

import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('.', import.meta.url));
const filters = process.argv.slice(2);
const matches = (file, name) => !filters.length || filters.some((f) => file.includes(f) || name.includes(f));

let passed = 0;
let failed = 0;
for (const f of readdirSync(DIR).filter((f) => f.endsWith('.test.mjs')).sort()) {
  const mod = await import(`./${f}`);
  if (!Array.isArray(mod.tests)) throw new Error(`tests/${f} must export \`tests\`, an array of [name, fn]`);
  for (const [name, fn] of mod.tests) {
    if (!matches(f, name)) continue;
    const label = `${f.replace('.test.mjs', '')}: ${name}`;
    try {
      await fn();
      passed++;
      console.log(`  ok    ${label}`);
    } catch (e) {
      failed++;
      console.log(`  FAIL  ${label}\n        ${String(e.stack ?? e).split('\n').slice(0, 6).join('\n        ')}`);
    }
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
