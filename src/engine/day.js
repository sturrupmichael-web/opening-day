// One day at the park: draw a queue, play Showtimes, use Closures, hit the target.
// Every function takes a day and returns a new one (the input is never changed), and
// every move is logged, so seed + log replays a day exactly.
//
//   let day = createDay({ seed: 'abc', target: 300 });
//   ({ day, result } = playShowtime(day, [0, 2, 3]));   // indices into day.queue
//   day = closeCards(day, [1, 4]);
//   const { day: after, tickets } = endDay(day);
//   deckAfter(day)  // the run's deck for tomorrow (broken / demolished cards gone)
//
// A Boss Event's rules (data/bosses.js) arrive as `boss`. Showtimes and target are
// passed in already adjusted for the boss and Park Upgrades (see run.js).

import { classicDeck, ENHANCEMENTS, LAND_IDS } from '../../data/rides.js';
import { DEFAULTS } from '../../data/weeks.js';
import { MASCOT_BY_ID, hasPassive, sumPassive } from '../../data/mascots.js';
import { createRng, rand, randInt, shuffle } from './rng.js';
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
  boss = null,
  tickets = 0,
  stats = { combos: {} },
} = {}) {
  const weatherBlocked = boss?.weather && hasPassive(mascots, 'weatherProof');
  const day = {
    rng: { ...rng },
    drawPile: [],
    queue: [],
    discard: [],
    broken: [],
    target,
    attendance: 0,
    showtimes,
    showtimesLeft: showtimes,
    closuresLeft: closures,
    closuresUsed: 0,
    queueSize,
    mascots: structuredClone(mascots),
    comboLevels: { ...comboLevels },
    debuffedLands: [...debuffedLands, ...(boss?.debuffLand && !weatherBlocked ? [boss.debuffLand] : [])],
    boss: boss ? { ...boss, weatherBlocked: !!weatherBlocked } : null,
    stormLand: null,
    tickets,
    ticketsEarned: 0,
    ticketsSpent: 0,
    stats: structuredClone(stats),
    combosToday: [],
    created: [], // consumables made by stamps: { kind: 'blueprint' } or { kind: 'plan', combo }
    status: 'playing',
    log: [],
  };
  day.drawPile = shuffle(day.rng, 'deck', deck.map(clean));
  draw(day, true);
  return day;
}

/** Strips the per-day flags (face down, stuck) from a card. */
function clean(card) {
  const { faceDown, stuck, ...rest } = card;
  return rest;
}

function draw(day, first = false) {
  const b = day.boss;
  while (day.queue.length < day.queueSize && day.drawPile.length) {
    const card = day.drawPile.shift();
    if ((first && b?.faceDownFirst) || (b?.headlinersFaceDown && !b.weatherBlocked && card.rank >= 11 && card.rank <= 13)) card.faceDown = true;
    day.queue.push(card);
  }
  if (b?.stuckEachShowtime) {
    for (const c of day.queue) delete c.stuck;
    if (day.queue.length > 1) day.queue[randInt(day.rng, 'bosses', 0, day.queue.length - 1)].stuck = true;
  }
  if (b?.randomLandEachShowtime && !b.weatherBlocked) day.stormLand = LAND_IDS[randInt(day.rng, 'bosses', 0, 3)];
}

function checkIndices(day, indices, max, what) {
  if (day.status !== 'playing') throw new Error(`The day is over (${day.status})`);
  if (!Array.isArray(indices) || indices.length < 1 || indices.length > max) throw new Error(`${what} 1 to ${max} cards`);
  if (new Set(indices).size !== indices.length) throw new Error(`${what}: the same card twice`);
  for (const i of indices) if (!Number.isInteger(i) || i < 0 || i >= day.queue.length) throw new Error(`${what}: no card at ${i}`);
  if (indices.some((i) => day.queue[i].stuck)) throw new Error(`${what}: that ride is stuck (Ride Breakdown)`);
}

/** Why a set of queue indices can't be played right now, or null. */
export function playProblem(day, indices) {
  try {
    checkIndices(day, indices, DEFAULTS.maxPlay, 'Play');
  } catch (e) {
    return e.message;
  }
  if (day.boss?.exactlyFive && indices.length !== Math.min(5, day.queue.filter((c) => !c.stuck).length)) return 'VIP Visit: play exactly 5 rides';
  return null;
}

/** Why a set of queue indices can't be closed right now, or null. */
export function closeProblem(day, indices) {
  try {
    checkIndices(day, indices, DEFAULTS.maxClose, 'Close');
  } catch (e) {
    return e.message;
  }
  if (day.closuresLeft <= 0) return 'No Closures left';
  const cost = day.boss?.closureCost ?? 0;
  if (cost && day.tickets + day.ticketsEarned - day.ticketsSpent < cost) return 'Budget Cut: no Tickets for a Closure';
  return null;
}

/** Plays the cards at `indices` (in queue order, left to right) as a Showtime. */
export function playShowtime(day, indices) {
  const problem = playProblem(day, indices);
  if (problem) throw new Error(problem);
  const d = structuredClone(day);
  const order = [...indices].sort((a, b) => a - b);
  const played = order.map((i) => d.queue[i]);
  for (const c of played) delete c.faceDown;
  const held = d.queue.filter((_, i) => !order.includes(i));

  const result = score(played, {
    mascots: d.mascots,
    comboLevels: d.comboLevels,
    showtimesLeft: d.showtimesLeft,
    target: d.target,
    debuffedLands: d.stormLand ? [...d.debuffedLands, d.stormLand] : d.debuffedLands,
    held,
    disabledMascots: d.boss?.disableLeftMascot ? [0] : [],
    stats: d.stats,
  });

  // Boss rules that change the whole hand's score.
  const bossStep = (op) => result.steps.push({ source: { kind: 'boss' }, op, amount: null, guests: result.guests, thrill: result.thrill });
  if (d.boss?.oneCombo && d.combosToday.length && result.combo !== d.combosToday[0]) {
    result.total = 0;
    bossStep('blocked');
  } else if (d.boss?.repeatHalf && d.combosToday.includes(result.combo)) {
    result.total = Math.floor(result.total / 2);
    bossStep('halved');
  }
  result.onFire = result.total >= d.target;

  d.attendance += result.total;
  d.showtimesLeft -= 1;
  d.ticketsEarned += result.tickets;
  d.combosToday.push(result.combo);
  d.stats.combos[result.combo] = (d.stats.combos[result.combo] ?? 0) + 1;

  // Fast Lane cards may break down and leave the deck (never with a Mechanic).
  const broken = [];
  for (const card of played) {
    if (card.enhancement === 'fastLane' && !hasPassive(d.mascots, 'noBreakdowns') && rand(d.rng, 'deck') < ENHANCEMENTS.fastLane.breakChance) {
      broken.push(card);
    }
  }
  d.broken.push(...broken);
  d.discard.push(...played.filter((c) => !broken.includes(c)).map(clean));
  d.queue = held;
  for (const c of d.queue) if (d.boss?.faceDownFirst) delete c.faceDown;
  draw(d);

  d.log.push(['play', indices]);
  if (d.attendance >= d.target) d.status = 'won';
  else if (d.showtimesLeft <= 0) d.status = 'lost';
  return { day: d, result: { ...result, broken: broken.map((c) => c.id) } };
}

/** Closes (discards) the cards at `indices` and redraws. */
export function closeCards(day, indices) {
  const problem = closeProblem(day, indices);
  if (problem) throw new Error(problem);
  const d = structuredClone(day);
  const closed = d.queue.filter((_, i) => indices.includes(i));
  const chance = sumPassive(d.mascots, 'lostAndFound');
  for (const c of closed) {
    delete c.faceDown;
    if (chance && rand(d.rng, 'deck') < Math.min(1, chance) && c.enhancement !== 'concrete') c.enhancement = 'goldTrim';
    if (c.stamp === 'purple') d.created.push({ kind: 'blueprint' });
  }
  d.discard.push(...closed.map(clean));
  d.queue = d.queue.filter((_, i) => !indices.includes(i));
  d.closuresLeft -= 1;
  d.closuresUsed += 1;
  d.ticketsSpent += d.boss?.closureCost ?? 0;
  if (d.boss?.faceDownFirst) for (const c of d.queue) delete c.faceDown;
  draw(d);
  d.log.push(['close', indices]);
  return d;
}

/**
 * End-of-day effects: Gold Trim in the queue pays, mascots run onDayEnd (and may leave).
 * `ticketsHeld` is the run's Tickets before today's pay (Parking Lot reads it).
 */
export function endDay(day, ticketsHeld = day.tickets) {
  const d = structuredClone(day);
  let tickets = 0;
  for (const card of d.queue) {
    tickets += ENHANCEMENTS[card.enhancement]?.ticketsHeldAtDayEnd ?? 0;
    if (card.stamp === 'blue' && d.combosToday.length) d.created.push({ kind: 'plan', combo: d.combosToday.at(-1) });
  }
  const kept = [];
  const won = d.status === 'won';
  d.mascots.forEach((m, i) => {
    let def = MASCOT_BY_ID[m.id];
    let self = m;
    if (def.copiesRight) {
      for (let j = i + 1; j < d.mascots.length && def.copiesRight; j++) [def, self] = [MASCOT_BY_ID[d.mascots[j].id], { ...d.mascots[j], state: { ...d.mascots[j].state } }];
    }
    const out = def.copiesRight ? {} : def.onDayEnd?.({ day: d, won, tickets: ticketsHeld }, self) ?? {};
    tickets += out.tickets ?? 0;
    if (!(out.remove && self === m)) kept.push(m);
  });
  d.mascots = kept;
  return { day: d, tickets };
}

/** The run's deck after this day: everything except cards that broke or were demolished. */
export function deckAfter(day) {
  return [...day.drawPile, ...day.queue, ...day.discard].map(clean);
}

/** Rebuilds a day from its options and move log (for replays and server-side checks). */
export function replayDay(options, log) {
  let day = createDay(options);
  for (const [move, indices] of log) {
    day = move === 'play' ? playShowtime(day, indices).day : closeCards(day, indices);
  }
  return day;
}
