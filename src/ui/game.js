// The playable day (Milestone 2): selection, Showtimes, Closures and the scoring
// animation, on top of the pure engine. No DOM here; main.js wires input and drawing.
//
// While a Showtime animates, the engine has already moved on (`anim.nextDay`); the
// screen replays result.steps one pop at a time and only then commits the new day.

import { createDay, playShowtime, closeCards } from '../engine/day.js';
import { makeMascot } from '../../data/mascots.js';
import { dayTarget, DEFAULTS } from '../../data/weeks.js';
import { tick, kaChing, thud, fanfare } from '../audio.js';

export const STEP_MS = 260;
export const TOTAL_MS = 900;

/** Queue indices in the order they are shown: highest rank first, then by land. */
export function displayOrder(queue) {
  const landOrder = { thrill: 0, splash: 1, story: 2, midnight: 3 };
  return queue
    .map((c, i) => i)
    .sort((a, b) => queue[b].rank - queue[a].rank || landOrder[queue[a].land] - landOrder[queue[b].land]);
}

export function createGame({ seed, mascots = ['ticketTaker', 'twinSpinners'], speed = 1, week = 1, dayIndex = 0 } = {}) {
  const game = {
    seed: String(seed ?? Math.floor(Math.random() * 1e9)),
    dayNumber: 1,
    week,
    dayIndex,
    mascotIds: mascots,
    speed,
    selected: [],
    anim: null,
    flash: null,
    day: null,
  };
  startDay(game);
  return game;
}

function startDay(game) {
  game.day = createDay({
    seed: `${game.seed}:${game.dayNumber}`,
    target: dayTarget(game.week, game.dayIndex),
    mascots: game.mascotIds.map((id) => makeMascot(id)),
  });
  game.selected = [];
  game.anim = null;
}

export function nextDay(game) {
  game.dayNumber += 1;
  startDay(game);
}

export const busy = (game) => game.anim !== null;

export function toggle(game, queueIndex) {
  if (busy(game) || game.day.status !== 'playing') return;
  const at = game.selected.indexOf(queueIndex);
  if (at >= 0) game.selected.splice(at, 1);
  else if (game.selected.length < DEFAULTS.maxPlay) game.selected.push(queueIndex);
  else game.flash = { text: 'Up to 5 rides', age: 0 };
}

export function canPlay(game) {
  return !busy(game) && game.day.status === 'playing' && game.selected.length > 0;
}
export function canClose(game) {
  return canPlay(game) && game.day.closuresLeft > 0;
}

export function play(game) {
  if (!canPlay(game)) return false;
  const order = [...game.selected].sort((a, b) => a - b);
  const played = order.map((i) => game.day.queue[i]);
  const { day, result } = playShowtime(game.day, order);
  game.anim = { played, result, nextDay: day, step: 0, t: 0, phase: 'steps', pops: [], shown: { ...result.steps[0] } };
  game.selected = [];
  return true;
}

export function close(game) {
  if (!canClose(game)) return false;
  game.day = closeCards(game.day, [...game.selected].sort((a, b) => a - b));
  game.selected = [];
  thud();
  return true;
}

/** Advances the animation by dt milliseconds. Returns true while something moves. */
export function update(game, dt) {
  if (game.flash) {
    game.flash.age += dt;
    if (game.flash.age > 1200) game.flash = null;
  }
  const a = game.anim;
  if (!a) return !!game.flash;
  for (const p of a.pops) p.age += dt;
  a.pops = a.pops.filter((p) => p.age < 700);
  a.t += dt * game.speed;

  if (a.phase === 'steps') {
    while (a.t >= STEP_MS && a.phase === 'steps') {
      a.t -= STEP_MS;
      a.step += 1;
      const s = a.result.steps[a.step];
      if (!s) {
        a.phase = 'total';
        a.t = 0;
        if (a.result.onFire) kaChing();
        break;
      }
      a.shown = { ...s };
      a.pops.push({ step: s, age: 0 });
      if (s.op === 'xThrill') kaChing();
      else tick(a.step);
    }
  } else if (a.phase === 'total' && a.t >= TOTAL_MS) {
    game.day = a.nextDay;
    game.anim = null;
    if (game.day.status !== 'playing') fanfare(game.day.status === 'won');
  }
  return true;
}

/** Jumps to the end of the current animation (tap during scoring). */
export function skip(game) {
  const a = game.anim;
  if (!a) return;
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
  return game.anim ? game.anim.nextDay.attendance - (game.anim.phase === 'total' ? 0 : game.anim.result.total) : game.day.attendance;
}
