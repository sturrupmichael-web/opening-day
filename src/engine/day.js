// One day at the park: draw a queue, play Showtimes, use Closures, hit the target.
// Every function takes a day and returns a new one (the input is never changed), and
// every move is logged, so seed + log replays a day exactly.
//
//   let day = createDay({ seed: 'abc', target: 300 });
//   ({ day, result } = playShowtime(day, [0, 2, 3]));   // indices into day.queue
//   day = closeCards(day, [1, 4]);
//   const { day: after, tickets } = endDay(day);

import { classicDeck, ENHANCEMENTS } from '../../data/rides.js';
import { DEFAULTS } from '../../data/weeks.js';
import { MASCOT_BY_ID } from '../../data/mascots.js';
import { createRng, rand, shuffle } from './rng.js';
import { score } from './score.js';

export function createDay({
  seed = 'opening-day',
  rng = createRng(seed),
  deck = classicDeck(),
  target = 300,
  showtimes = DEFAULTS.showtimes,
  closures = DEFAULTS.closures,
  queueSize = DEFAULTS.queueSize,
  mascots = [],
  comboLevels = {},
  debuffedLands = [],
} = {}) {
  const day = {
    rng: { ...rng },
    drawPile: [],
    queue: [],
    discard: [],
    broken: [],
    target,
    attendance: 0,
    showtimesLeft: showtimes,
    closuresLeft: closures,
    queueSize,
    mascots: structuredClone(mascots),
    comboLevels: { ...comboLevels },
    debuffedLands: [...debuffedLands],
    status: 'playing',
    log: [],
  };
  day.drawPile = shuffle(day.rng, 'deck', deck);
  draw(day);
  return day;
}

function draw(day) {
  while (day.queue.length < day.queueSize && day.drawPile.length) day.queue.push(day.drawPile.shift());
}

function checkIndices(day, indices, max, what) {
  if (day.status !== 'playing') throw new Error(`The day is over (${day.status})`);
  if (!Array.isArray(indices) || indices.length < 1 || indices.length > max) throw new Error(`${what} 1 to ${max} cards`);
  if (new Set(indices).size !== indices.length) throw new Error(`${what}: the same card twice`);
  for (const i of indices) if (!Number.isInteger(i) || i < 0 || i >= day.queue.length) throw new Error(`${what}: no card at ${i}`);
}

const hasMascot = (day, id) => day.mascots.some((m) => m.id === id);

/** Plays the cards at `indices` (in queue order, left to right) as a Showtime. */
export function playShowtime(day, indices) {
  checkIndices(day, indices, DEFAULTS.maxPlay, 'Play');
  const d = structuredClone(day);
  const order = [...indices].sort((a, b) => a - b);
  const played = order.map((i) => d.queue[i]);
  const held = d.queue.filter((_, i) => !order.includes(i));

  const result = score(played, {
    mascots: d.mascots,
    comboLevels: d.comboLevels,
    showtimesLeft: d.showtimesLeft,
    target: d.target,
    debuffedLands: d.debuffedLands,
    held,
  });
  d.attendance += result.total;
  d.showtimesLeft -= 1;
  d.tickets = (d.tickets ?? 0) + result.tickets;

  // Fast Lane cards may break down and leave the deck (not with a Mechanic, Milestone 3).
  const broken = [];
  for (const card of played) {
    if (card.enhancement === 'fastLane' && !hasMascot(d, 'mechanic') && rand(d.rng, 'deck') < ENHANCEMENTS.fastLane.breakChance) {
      broken.push(card);
    }
  }
  d.broken.push(...broken);
  d.discard.push(...played.filter((c) => !broken.includes(c)));
  d.queue = held;
  draw(d);

  d.log.push(['play', indices]);
  if (d.attendance >= d.target) d.status = 'won';
  else if (d.showtimesLeft <= 0) d.status = 'lost';
  return { day: d, result: { ...result, broken: broken.map((c) => c.id) } };
}

/** Closes (discards) the cards at `indices` and redraws. */
export function closeCards(day, indices) {
  checkIndices(day, indices, DEFAULTS.maxClose, 'Close');
  if (day.closuresLeft <= 0) throw new Error('No Closures left');
  const d = structuredClone(day);
  d.discard.push(...d.queue.filter((_, i) => indices.includes(i)));
  d.queue = d.queue.filter((_, i) => !indices.includes(i));
  d.closuresLeft -= 1;
  draw(d);
  d.log.push(['close', indices]);
  return d;
}

/** End-of-day effects: Gold Trim in the queue pays, mascots run onDayEnd (and may leave). */
export function endDay(day) {
  const d = structuredClone(day);
  let tickets = 0;
  for (const card of d.queue) tickets += ENHANCEMENTS[card.enhancement]?.ticketsHeldAtDayEnd ?? 0;
  const kept = [];
  for (const m of d.mascots) {
    const out = MASCOT_BY_ID[m.id].onDayEnd?.(d, m) ?? {};
    tickets += out.tickets ?? 0;
    if (!out.remove) kept.push(m);
  }
  d.mascots = kept;
  return { day: d, tickets };
}

/** Rebuilds a day from its options and move log (for replays and server-side checks). */
export function replayDay(options, log) {
  let day = createDay(options);
  for (const [move, indices] of log) {
    day = move === 'play' ? playShowtime(day, indices).day : closeCards(day, indices);
  }
  return day;
}
