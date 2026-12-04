// What the player has done across runs: unlocks, the Park Map's discoveries, a few
// records, and the run in progress (autosaved as seed + move log after every action).
// Everything lives in localStorage; when the browser refuses it, progress lasts for
// this visit only.

import { PARKS } from '../data/parks.js';
import { MAX_CROWD } from '../data/crowd.js';
import { replayRun, WEEK_COUNT } from './engine/run.js';

const KEY = 'opening-day:profile';
const RUN_KEY = 'opening-day:run';

export function newProfile() {
  return {
    v: 1,
    runs: 0,
    wins: 0,
    bestWeek: 0,
    bestHand: 0,
    parks: ['classic'],
    maxCrowd: 1,
    found: { mascots: [], consumables: [], bosses: [], parks: ['classic'] },
  };
}

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage refused: keep it for this visit only.
  }
}

export function loadProfile() {
  const p = read(KEY);
  if (!p || p.v !== 1) return newProfile();
  const base = newProfile();
  return { ...base, ...p, found: { ...base.found, ...p.found } };
}
export const saveProfile = (p) => write(KEY, p);

/** Adds anything in `run` the player hasn't seen before. Returns the same object if nothing is new. */
export function discover(profile, run) {
  const seen = {
    mascots: [...run.mascots.map((m) => m.id), ...(run.shop?.shelf ?? []).filter((s) => s.kind === 'mascot').map((s) => s.mascot.id)],
    consumables: [...run.consumables, ...(run.shop?.shelf ?? []).filter((s) => s.id).map((s) => s.id)],
    bosses: run.weekPlan?.boss ? [run.weekPlan.boss.id] : [],
    parks: [run.park ?? 'classic'],
  };
  for (const c of run.pack?.choices ?? []) {
    if (c.mascot) seen.mascots.push(c.mascot.id);
    else if (typeof c.id === 'string' && !c.card) seen.consumables.push(c.id);
  }
  let next = profile;
  for (const [kind, ids] of Object.entries(seen)) {
    const add = [...new Set(ids)].filter((id) => id && !next.found[kind].includes(id));
    if (add.length) next = { ...next, found: { ...next.found, [kind]: [...next.found[kind], ...add] } };
  }
  return next;
}

/**
 * Records a finished run (phase 'won' or 'lost'). Returns the new profile and what it
 * unlocked: [{ kind: 'park', name } | { kind: 'crowd', level }].
 */
export function finishRun(profile, run) {
  const won = run.phase === 'won';
  const summary = { won, week: won ? WEEK_COUNT + 1 : run.week, crowd: run.crowd ?? 1, park: run.park ?? 'classic', mascots: run.mascots.map((m) => m.id) };
  const p = structuredClone(profile);
  p.runs += 1;
  if (won) p.wins += 1;
  p.bestWeek = Math.max(p.bestWeek, Math.min(WEEK_COUNT, run.week));
  p.bestHand = Math.max(p.bestHand, run.stats.bestHand);
  const unlocked = [];
  for (const park of PARKS) {
    if (!p.parks.includes(park.id) && park.unlock?.(summary)) {
      p.parks.push(park.id);
      unlocked.push({ kind: 'park', id: park.id, name: park.name });
    }
  }
  if (won && summary.crowd >= p.maxCrowd && p.maxCrowd < MAX_CROWD) {
    p.maxCrowd = summary.crowd + 1;
    unlocked.push({ kind: 'crowd', level: p.maxCrowd });
  }
  return { profile: p, unlocked };
}

// ---------- the run in progress ----------

/** Saves a run as its options and move log (enough to rebuild it exactly). */
export function saveRun(run) {
  if (!run || run.phase === 'won' || run.phase === 'lost') return write(RUN_KEY, null);
  write(RUN_KEY, { options: { seed: run.seed, park: run.park, crowd: run.crowd }, log: run.log });
}

/** The saved run rebuilt from its log, or null (none, finished, or from an older version). */
export function loadRun() {
  const saved = read(RUN_KEY);
  if (!saved?.options || !Array.isArray(saved.log)) return null;
  try {
    const run = replayRun(saved.options, saved.log);
    return run.phase === 'won' || run.phase === 'lost' ? null : run;
  } catch {
    write(RUN_KEY, null);
    return null;
  }
}

export const clearRun = () => write(RUN_KEY, null);
