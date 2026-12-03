// Balance simulator: `npm run sim -- [runs] [seed]`, e.g. `npm run sim -- 1000`.
// Plays bot runs and prints win rate by week and mascot pick rates.

import { simulate, report } from '../src/sim/sim.js';

const runs = Number(process.argv[2]) || 200;
const seed = process.argv[3] ?? 'sim';
const t0 = Date.now();
const s = simulate({
  runs,
  seed,
  onProgress: (i, n) => {
    if (process.stdout.isTTY && i % 10 === 0) process.stdout.write(`\r${i}/${n}`);
  },
});
if (process.stdout.isTTY) process.stdout.write('\r');
console.log(report(s));
console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)} s`);
