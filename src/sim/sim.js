// Runs many bot runs and summarises them: win rate, how far runs get, and which
// mascots the bot ends up with. Used by tools/sim.mjs (command line) and sim.html.

import { playRun } from './bot.js';
import { WEEK_COUNT } from '../engine/run.js';

export function simulate({ runs = 200, seed = 'sim', park = 'classic', crowd = 1, onProgress } = {}) {
  const reached = Array(WEEK_COUNT + 2).fill(0);
  const lostAt = {};
  const picks = {};
  const held = {};
  let wins = 0;
  let bestHand = 0;
  for (let i = 0; i < runs; i++) {
    const run = playRun(`${seed}-${i}`, { park, crowd });
    if (run.phase === 'won') wins++;
    const week = run.phase === 'won' ? WEEK_COUNT + 1 : run.week;
    for (let w = 1; w <= week; w++) reached[w]++;
    if (run.phase !== 'won') {
      const key = `${run.week}.${run.dayIndex}`;
      lostAt[key] = (lostAt[key] ?? 0) + 1;
    }
    for (const [id, n] of Object.entries(run.stats.mascotsBought)) picks[id] = (picks[id] ?? 0) + n;
    for (const m of run.mascots) held[m.id] = (held[m.id] ?? 0) + 1;
    bestHand = Math.max(bestHand, run.stats.bestHand);
    onProgress?.(i + 1, runs);
  }
  return { runs, park, crowd, wins, winRate: wins / runs, reached, lostAt, picks, held, bestHand };
}

/** Plain-text report. */
export function report(s) {
  const pct = (n) => `${((100 * n) / s.runs).toFixed(1)}%`.padStart(6);
  const lines = [`${s.park ?? 'classic'} park, Crowd Level ${s.crowd ?? 1}: ${s.runs} runs, ${s.wins} won (${pct(s.wins).trim()}). Best single hand: ${s.bestHand.toLocaleString('en-US')}`, '', 'Reached week:'];
  for (let w = 1; w < s.reached.length - 1; w++) lines.push(`  week ${w}  ${pct(s.reached[w])}  ${'#'.repeat(Math.round((40 * s.reached[w]) / s.runs))}`);
  lines.push(`  won     ${pct(s.reached.at(-1))}`, '', 'Lost on (week.day, 0 Weekday / 1 Weekend / 2 Boss):');
  for (const [k, n] of Object.entries(s.lostAt).sort((a, b) => b[1] - a[1]).slice(0, 10)) lines.push(`  ${k}  ${pct(n)}`);
  lines.push('', 'Mascots bought (per run):');
  for (const [id, n] of Object.entries(s.picks).sort((a, b) => b[1] - a[1])) lines.push(`  ${id.padEnd(20)} ${(n / s.runs).toFixed(2)}`);
  return lines.join('\n');
}
