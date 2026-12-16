// The game screen's state and actions, on top of the pure run engine (engine/run.js).
// No DOM here; main.js wires input and render.js draws.
//
// While a Showtime animates, the engine has already moved on (`anim.next`); the screen
// replays result.steps one pop at a time and only then shows the new state.
//
// game.focus is whatever the player tapped for details (a mascot, a consumable, a shop
// item, a pack choice). The info panel shows it with its action buttons.

import * as R from '../engine/run.js';
import { DEFAULTS } from '../../data/weeks.js';
import { MASCOT_BY_ID, makeMascot } from '../../data/mascots.js';
import { tick, kaChing, thud, fanfare, rideSound } from '../audio.js';

export const STEP_MS = 260;
export const TOTAL_MS = 900;
/** Played cards fly from the queue to the stage before scoring starts. */
export const FLY_MS = 320;

/** Queue indices in the order they are shown: highest rank first, then by land. */
export function displayOrder(queue) {
  const landOrder = { thrill: 0, splash: 1, story: 2, midnight: 3 };
  return queue
    .map((c, i) => i)
    .sort((a, b) => queue[b].rank - queue[a].rank || landOrder[queue[a].land] - landOrder[queue[b].land]);
}

export function createGame({ seed, speed = 1, mascots = [] } = {}) {
  const game = { speed, selected: [], anim: null, flash: null, focus: null, runNumber: 0, baseSeed: String(seed ?? Math.floor(Math.random() * 1e9)), startMascots: mascots };
  newRun(game);
  return game;
}

/** Starts a new run in starting park `park` at Crowd Level `crowd` (remembered for next time). */
export function newRun(game, { park = game.lastPark ?? 'classic', crowd = game.lastCrowd ?? 1 } = {}) {
  game.runNumber += 1;
  const seed = game.runNumber === 1 ? game.baseSeed : `${game.baseSeed}-${game.runNumber}`;
  game.lastPark = park;
  game.lastCrowd = crowd;
  game.run = R.createRun({ seed, park, crowd });
  game.picker = null;
  game.unlocked = null;
  // For playtesting: ?mascots=... hands you mascots at the start.
  for (const id of game.startMascots) if (MASCOT_BY_ID[id]) game.run.mascots.push(makeMascot(id, { price: 4 }));
  game.selected = [];
  game.anim = null;
  game.focus = null;
}

/** Picks up a saved run where it left off. */
export function resume(game, run) {
  game.run = run;
  game.lastPark = run.park;
  game.lastCrowd = run.crowd;
  game.selected = [];
  game.anim = null;
  game.focus = null;
}

export const busy = (game) => game.anim !== null;
export const phase = (game) => game.run.phase;
export const day = (game) => game.run.day;

function say(game, text) {
  game.flash = { text, age: 0 };
}

/** Runs an engine action; on a refusal, shows why instead of throwing. */
function act(game, fn) {
  try {
    game.run = fn(game.run);
    return true;
  } catch (e) {
    say(game, e.message);
    return false;
  }
}

// ---------- day ----------

export function toggle(game, queueIndex) {
  if (busy(game) || phase(game) !== 'day') return;
  const card = day(game).queue[queueIndex];
  if (card?.stuck) return say(game, 'That ride is stuck');
  const at = game.selected.indexOf(queueIndex);
  if (at >= 0) game.selected.splice(at, 1);
  else if (game.selected.length < DEFAULTS.maxPlay) game.selected.push(queueIndex);
  else return say(game, 'Up to 5 rides');
  game.squash = { index: queueIndex, at: game.clock ?? 0 };
}

const sortedSelection = (game) => [...game.selected].sort((a, b) => a - b);

export function canPlay(game) {
  return !busy(game) && phase(game) === 'day' && game.selected.length > 0 && !R.playProblem(day(game), sortedSelection(game));
}
export function canClose(game) {
  return !busy(game) && phase(game) === 'day' && game.selected.length > 0 && !R.closeProblem(day(game), sortedSelection(game));
}

export function play(game) {
  if (busy(game) || phase(game) !== 'day' || !game.selected.length) return false;
  const order = sortedSelection(game);
  const problem = R.playProblem(day(game), order);
  if (problem) return say(game, problem), false;
  const played = order.map((i) => day(game).queue[i]);
  const { run, result } = R.play(game.run, order);
  const fly = game.settings?.reducedMotion ? FLY_MS : 0;
  game.anim = { played, order, result, next: run, step: 0, t: 0, fly, phase: 'steps', pops: [], shown: { ...result.steps[0] }, before: day(game).attendance };
  game.selected = [];
  game.focus = null;
  return true;
}

export function close(game) {
  if (busy(game) || phase(game) !== 'day' || !game.selected.length) return false;
  const ok = act(game, (r) => R.close(r, sortedSelection(game)));
  if (ok) {
    game.selected = [];
    thud();
  }
  return ok;
}

/** Advances the animation by dt milliseconds. Returns true while something moves. */
export function update(game, dt) {
  game.clock = (game.clock ?? 0) + dt;
  // Screen shake decays on its own (render.js caps and applies it).
  game.shake = Math.max(0, (game.shake ?? 0) - dt / 120);
  if (game.flash) {
    game.flash.age += dt;
    if (game.flash.age > 1500) game.flash = null;
  }
  const a = game.anim;
  if (!a) return !!game.flash;
  for (const p of a.pops) p.age += dt;
  a.pops = a.pops.filter((p) => p.age < 700);
  if (a.fly < FLY_MS) {
    a.fly += dt * game.speed;
    return true;
  }
  a.t += dt * game.speed;

  if (a.phase === 'steps') {
    while (a.t >= STEP_MS && a.phase === 'steps') {
      a.t -= STEP_MS;
      a.step += 1;
      const s = a.result.steps[a.step];
      if (!s) {
        a.phase = 'total';
        a.t = 0;
        if (a.result.onFire) {
          kaChing();
          shake(game, 4);
        }
        break;
      }
      a.shown = { ...s };
      a.pops.push({ step: s, age: 0 });
      if (s.op === 'xThrill') {
        kaChing();
        shake(game, 2);
      } else tick(a.step);
      // Which counter jumps: render.js shakes it briefly.
      if (s.op === 'guests') game.bump = { which: 'guests', at: game.clock };
      if (s.op === 'thrill' || s.op === 'xThrill') game.bump = { which: 'thrill', at: game.clock };
      if (s.source?.kind === 'card' && s.op === 'guests') rideSound(a.played[s.source.index]?.land);
    }
  } else if (a.phase === 'total' && a.t >= TOTAL_MS) {
    game.run = a.next;
    game.anim = null;
    if (phase(game) === 'payout') fanfare(true);
    if (phase(game) === 'lost') fanfare(false);
  }
  return true;
}

/** Adds screen shake, capped at 4 px. */
function shake(game, amount) {
  game.shake = Math.min(4, (game.shake ?? 0) + amount);
}

/** Jumps to the end of the current animation (tap during scoring). */
export function skip(game) {
  const a = game.anim;
  if (!a) return;
  a.fly = FLY_MS;
  if (a.phase === 'steps') {
    a.step = a.result.steps.length - 1;
    a.shown = { ...a.result.steps[a.step] };
    a.t = STEP_MS;
  } else {
    a.t = TOTAL_MS;
  }
}

/** Attendance as shown: the old figure until the total lands. */
export function shownAttendance(game) {
  const a = game.anim;
  if (a) return a.before + (a.phase === 'total' ? a.result.total : 0);
  return day(game)?.attendance ?? 0;
}

// ---------- week preview, payout, run end ----------

export const startDay = (game) => act(game, R.startDay) && ((game.focus = null), true);
export const skipDay = (game) => act(game, R.skipDay);
export const collect = (game) => act(game, R.collectPayout);

// ---------- shop and packs ----------

export const reroll = (game) => act(game, R.reroll);
export const leaveShop = (game) => act(game, R.leaveShop) && ((game.focus = null), true);
export const skipPack = (game) => act(game, R.skipPack) && ((game.focus = null), true);

// ---------- focus (the info panel) and its actions ----------

export function setFocus(game, focus) {
  if (busy(game)) return;
  const same = game.focus && focus && game.focus.type === focus.type && game.focus.index === focus.index;
  game.focus = same ? null : focus;
}

/**
 * The info panel's buttons for the current focus: [{ id, label, enabled }].
 * id is passed to focusAction.
 */
export function focusActions(game) {
  const f = game.focus;
  const run = game.run;
  if (!f) return [];
  if (f.type === 'mascot') {
    if (['shop', 'select'].includes(run.phase)) return [{ id: 'sell', label: `SELL +${R.sellValue(run.mascots[f.index])}`, enabled: true }];
    return [];
  }
  if (f.type === 'consumable') {
    const problem = R.useProblem(run, f.index, sortedSelection(game));
    return [
      { id: 'use', label: 'USE', enabled: !problem, why: problem },
      { id: 'discard', label: 'DISCARD', enabled: true },
    ];
  }
  if (f.type === 'shelf' || f.type === 'pack' || f.type === 'voucher') {
    const problem = R.buyProblem(run, f.type, f.index);
    return [{ id: 'buy', label: 'BUY', enabled: !problem, why: problem }];
  }
  if (f.type === 'choice') {
    const problem = R.packProblem(run, f.index);
    return [{ id: 'take', label: 'TAKE', enabled: !problem, why: problem }];
  }
  return [];
}

export function focusAction(game, id) {
  const f = game.focus;
  if (!f) return false;
  const action = focusActions(game).find((a) => a.id === id);
  if (!action) return false;
  if (!action.enabled) return say(game, action.why ?? 'Not now'), false;
  let ok = false;
  if (id === 'sell') ok = act(game, (r) => R.sellMascot(r, f.index));
  else if (id === 'use') {
    ok = act(game, (r) => R.useConsumable(r, f.index, sortedSelection(game)));
    if (ok) game.selected = [];
  } else if (id === 'discard') ok = act(game, (r) => R.discardConsumable(r, f.index));
  else if (id === 'buy') ok = act(game, (r) => R.buy(r, f.type, f.index));
  else if (id === 'take') ok = act(game, (r) => R.choosePack(r, f.index));
  if (ok) game.focus = null;
  return ok;
}

export function moveMascot(game, from, to) {
  if (busy(game) || from === to) return false;
  return act(game, (r) => R.moveMascot(r, from, to));
}
