// Balance simulator: `npm run sim -- [runs] [seed] [park] [crowd]`, e.g.
// `npm run sim -- 1000` or `npm run sim -- 500 sim haunt 3`.
// Plays bot runs and prints win rate by week and mascot pick rates.

import { simulate, report } from '../src/sim/sim.js';

const runs = Number(process.argv[2]) || 200;
const seed = process.argv[3] ?? 'sim';
const park = process.argv[4] ?? 'classic';
const crowd = Number(process.argv[5]) || 1;
const t0 = Date.now();
const s = simulate({
  runs,
  seed,
  park,
  crowd,
  onProgress: (i, n) => {
    if (process.stdout.isTTY && i % 10 === 0) process.stdout.write(`\r${i}/${n}`);
  },
});
if (process.stdout.isTTY) process.stdout.write('\r');
console.log(report(s));
console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)} s`);
