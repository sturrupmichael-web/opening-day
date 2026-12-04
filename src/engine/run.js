// A whole run: one season of 8 weeks × 3 days, the Gift Shop between days, Tickets and
// interest, Boss Events, Promo Tags, consumables and Park Upgrades.
//
// Like day.js, every action takes a run and returns a new one (inputs never change),
// and actions log themselves (run.log), so seed + log replays a run.
//
// Phases (run.phase):
//   'select'  week preview: play the next day, or skip a Weekday/Weekend for its Promo Tag
//   'day'     playing run.day (see day.js)
//   'payout'  the day is won; run.payout lists the Tickets earned
//   'shop'    the Gift Shop (run.shop)
//   'pack'    choosing from an opened Souvenir Pack (run.pack); returns to run.pack.back
//   'won'     week 8's Boss Event beaten
//   'lost'    out of Showtimes

import { makeCard, LAND_IDS, ENHANCEMENTS, EDITIONS, STAMPS } from '../../data/rides.js';
import { COMBO_BY_ID } from '../../data/combos.js';
import { DEFAULTS, dayTarget, WEEKS, DAY_KINDS } from '../../data/weeks.js';
import { MASCOTS, MASCOT_BY_ID, RARITIES, makeMascot, sumPassive } from '../../data/mascots.js';
import { bossPool, BOSSES } from '../../data/bosses.js';
import { PARK_BY_ID } from '../../data/parks.js';
import { crowdRules, RENTAL_DAYS } from '../../data/crowd.js';
import { BLUEPRINTS, PLANS, FIREWORKS, CONSUMABLE_BY_ID, PRICES } from '../../data/consumables.js';
import { ECONOMY, SHELF_WEIGHTS, PACKS, PACK_BY_ID, RIDE_PACK_EXTRAS, VOUCHERS, VOUCHER_BY_ID, TAGS, TAG_BY_ID } from '../../data/shop.js';
import { createRng, rand, randInt } from './rng.js';
import { createDay, playShowtime, closeCards, endDay, deckAfter, playProblem, closeProblem } from './day.js';

export const WEEK_COUNT = WEEKS.length;

// ---------- small helpers ----------

export const pick = (rng, list, stream = 'shop') => list[randInt(rng, stream, 0, list.length - 1)];

function weighted(rng, entries, stream = 'shop') {
  const total = entries.reduce((n, [, w]) => n + w, 0);
  let x = rand(rng, stream) * total;
  for (const [v, w] of entries) if ((x -= w) < 0) return v;
  return entries.at(-1)[0];
}

function fail(msg) {
  throw new Error(msg);
}

const voucherSum = (run, key) => run.vouchers.reduce((n, id) => n + (VOUCHER_BY_ID[id][key] ?? 0), 0);
const voucherMax = (run, key, base) => run.vouchers.reduce((n, id) => Math.max(n, VOUCHER_BY_ID[id][key] ?? 0), base);

/** The run's starting park and its Crowd Level rules. */
export const parkOf = (run) => PARK_BY_ID[run.park ?? 'classic'];
export const crowdOf = (run) => crowdRules(run.crowd ?? 1);

export const mascotSlots = (run) => DEFAULTS.mascotSlots + voucherSum(run, 'mascotSlots') + (parkOf(run).mascotSlots ?? 0);
/** Slots in use: Season Pass mascots don't count. */
export const mascotsUsed = (run) => run.mascots.filter((m) => m.edition !== 'seasonPass').length;
export const hasMascotRoom = (run) => mascotsUsed(run) < mascotSlots(run);
export const interestCap = (run) => voucherMax(run, 'interestCap', ECONOMY.interestCap);
export const interestOn = (run, tickets = run.tickets) => Math.min(interestCap(run), Math.floor(Math.max(0, tickets) / ECONOMY.interestPer));
export const priceOf = (run, base) => Math.max(1, Math.round(base * (1 - voucherSum(run, 'discount')))) + (parkOf(run).priceBonus ?? 0);
export const rerollCost = (run) => Math.max(0, ECONOMY.rerollBase + run.shop.rerolls * ECONOMY.rerollStep - voucherSum(run, 'rerollDiscount'));
export const sellValue = (m) => Math.floor((m.price ?? 0) / 2) + (m.state?.sellBonus ?? 0);
export const isBossDay = (run) => run.dayIndex === 2;
export const dayPay = (run) => WEEKS[run.week - 1].pay[run.dayIndex];

/** Today's target and Boss Event (if it's the boss day). */
export function today(run) {
  const boss = isBossDay(run) ? run.weekPlan.boss : null;
  const scale = (boss?.targetScale ?? 1) * (parkOf(run).targetScale ?? 1) * (1 + crowdOf(run).targetGrowth * (run.week - 1));
  return { boss, target: Math.round(dayTarget(run.week, run.dayIndex) * scale) };
}

// ---------- creating a run ----------

/**
 * A new run. `park` is a starting park id (data/parks.js), `crowd` a Crowd Level 1–8
 * (data/crowd.js). Pass `deck` to override the park's deck (tests).
 */
export function createRun({ seed = 'opening-day', park = 'classic', crowd = 1, deck } = {}) {
  const p = PARK_BY_ID[park];
  if (!p) fail(`Unknown park: ${park}`);
  const run = {
    seed: String(seed),
    park,
    crowd: Math.max(1, Math.min(8, Math.round(crowd))),
    rng: createRng(seed),
    week: 1,
    dayIndex: 0,
    tickets: DEFAULTS.startingTickets + (p.startTickets ?? 0),
    deck: structuredClone(deck ?? p.deck()),
    mascots: (p.mascots ?? []).map((id) => makeMascot(id, { price: 0 })),
    consumables: [],
    comboLevels: {},
    vouchers: [],
    queueBonus: 0,
    closureBonus: 0,
    weekPlan: null,
    phase: 'select',
    day: null,
    payout: null,
    shop: null,
    pack: null,
    doublePay: false,
    nextId: 1,
    stats: { combos: {}, mascotsBought: {}, daysWon: 0, daysSkipped: 0, bestHand: 0, bigHands: 0, weekReached: 1 },
    log: [],
  };
  planWeek(run);
  return run;
}

function planWeek(run) {
  const pool = crowdOf(run).anyBoss && run.week < WEEK_COUNT ? BOSSES : bossPool(run.week);
  const boss = pick(run.rng, pool, 'bosses');
  const tags = [pick(run.rng, TAGS).id, pick(run.rng, TAGS).id];
  const unowned = VOUCHERS.filter((v) => !run.vouchers.includes(v.id));
  run.weekPlan = { boss, tags, voucher: unowned.length ? pick(run.rng, unowned).id : null };
}

const clone = (run) => structuredClone(run);
const record = (run, ...move) => run.log.push(move);

// ---------- week preview: play or skip ----------

export function startDay(run0) {
  if (run0.phase !== 'select') fail('Not at the week preview');
  const run = clone(run0);
  const { boss, target } = today(run);
  run.day = createDay({
    rng: run.rng,
    deck: run.deck,
    target,
    showtimes: Math.max(
      1,
      DEFAULTS.showtimes + voucherSum(run, 'showtimes') + sumPassive(run.mascots, 'extraShowtimes') + (boss?.showtimes ?? 0) + (parkOf(run).showtimes ?? 0) + (boss ? crowdOf(run).bossShowtimes : 0),
    ),
    closures: Math.max(0, DEFAULTS.closures + voucherSum(run, 'closures') + run.closureBonus + crowdOf(run).closures),
    queueSize: Math.max(1, DEFAULTS.queueSize + voucherSum(run, 'queue') + run.queueBonus),
    mascots: run.mascots,
    comboLevels: run.comboLevels,
    boss,
    tickets: run.tickets,
    stats: run.stats,
  });
  syncRng(run);
  run.phase = 'day';
  record(run, 'start');
  return run;
}

export function skipDay(run0) {
  if (run0.phase !== 'select') fail('Not at the week preview');
  if (isBossDay(run0)) fail("Boss Events can't be skipped");
  const run = clone(run0);
  const tag = TAG_BY_ID[run.weekPlan.tags[run.dayIndex]];
  run.stats.daysSkipped += 1;
  record(run, 'skip');
  advanceDay(run);
  if (tag.id === 'doubleTickets') run.doublePay = true;
  else if (tag.id === 'freeMascot') {
    if (hasMascotRoom(run)) run.mascots.push(newMascot(run, 'uncommon'));
    else run.tickets += 5;
  } else if (tag.id === 'freePack') openPackInto(run, weighted(run.rng, PACKS.map((p) => [p.id, p.weight])), 'select');
  return run;
}

function advanceDay(run) {
  run.dayIndex += 1;
  if (run.dayIndex > 2) {
    run.dayIndex = 0;
    run.week += 1;
    run.stats.weekReached = run.week;
    for (const m of run.mascots) MASCOT_BY_ID[m.id].onWeekEnd?.(m);
    planWeek(run);
  }
  run.phase = 'select';
}

// ---------- during a day ----------

// The day draws from the deck and bosses streams; the run owns shop and packs.
function syncRng(run) {
  run.rng.deck = run.day.rng.deck;
  run.rng.bosses = run.day.rng.bosses;
}

function syncFromDay(run) {
  syncRng(run);
  const { bestHand, bigHands = 0 } = run.stats;
  run.stats = structuredClone(run.day.stats);
  run.stats.bestHand = Math.max(bestHand, run.stats.bestHand);
  run.stats.bigHands = Math.max(bigHands, run.stats.bigHands ?? 0);
  run.comboLevels = { ...run.day.comboLevels };
}

export function play(run0, indices) {
  if (run0.phase !== 'day') fail('No day in progress');
  const run = clone(run0);
  const out = playShowtime(run.day, indices);
  run.day = out.day;
  syncFromDay(run);
  run.stats.bestHand = Math.max(run.stats.bestHand, out.result.total);
  // Hands over 10× the day's target light fireworks over the skyline.
  if (out.result.total >= 10 * out.day.target) run.stats.bigHands += 1;
  record(run, 'play', indices);
  finishDayIfOver(run);
  return { run, result: out.result };
}

export function close(run0, indices) {
  if (run0.phase !== 'day') fail('No day in progress');
  const run = clone(run0);
  run.day = closeCards(run.day, indices);
  syncRng(run);
  record(run, 'close', indices);
  return run;
}

export { playProblem, closeProblem };

function finishDayIfOver(run) {
  const d = run.day;
  if (d.status === 'playing') return;
  if (d.status === 'lost') {
    run.phase = 'lost';
    return;
  }
  const ticketsNow = run.tickets + d.ticketsEarned - d.ticketsSpent;
  const { day, tickets: endTickets } = endDay(d, ticketsNow);
  run.mascots = day.mascots;
  run.deck = deckAfter(day);
  for (const c of day.created) {
    if (run.consumables.length >= ECONOMY.consumableSlots) break;
    run.consumables.push(c.kind === 'plan' ? `plan-${c.combo}` : pick(run.rng, BLUEPRINTS).id);
  }
  const lines = [
    { label: `${DAY_KINDS[run.dayIndex].name} pay`, tickets: dayPay(run) },
    { label: `Unused Showtimes (${d.showtimesLeft})`, tickets: d.showtimesLeft * ECONOMY.perUnusedShowtime },
  ];
  if (endTickets) lines.push({ label: 'Gold Trim and mascots', tickets: endTickets });
  const upkeep = crowdOf(run).upkeep * run.mascots.length;
  if (upkeep) lines.push({ label: `Mascot upkeep (${run.mascots.length})`, tickets: -upkeep });
  // Rented mascots count down a day and go home at 0.
  for (const m of run.mascots) if (m.rented) m.rented -= 1;
  const leaving = run.mascots.filter((m) => m.rented === 0);
  for (const m of leaving) lines.push({ label: `${MASCOT_BY_ID[m.id].name} went home (rented)`, tickets: 0, already: true });
  run.mascots = run.mascots.filter((m) => m.rented !== 0);
  if (run.doublePay) lines.push({ label: 'Double Tickets tag', tickets: lines.reduce((n, l) => n + l.tickets, 0) });
  lines.push({ label: `Interest (1 per ${ECONOMY.interestPer}, max ${interestCap(run)})`, tickets: interestOn(run, ticketsNow) });
  if (d.ticketsEarned) lines.unshift({ label: 'Gold Stamps today', tickets: d.ticketsEarned, already: true });
  if (d.ticketsSpent) lines.unshift({ label: 'Budget Cut Closures', tickets: -d.ticketsSpent, already: true });
  run.tickets = ticketsNow;
  run.doublePay = false;
  run.payout = { lines, total: lines.filter((l) => !l.already).reduce((n, l) => n + l.tickets, 0) };
  run.stats.daysWon += 1;
  run.phase = 'payout';
}

export function collectPayout(run0) {
  if (run0.phase !== 'payout') fail('Nothing to collect');
  const run = clone(run0);
  run.tickets += run.payout.total;
  run.payout = null;
  run.day = null;
  record(run, 'collect');
  if (run.week === WEEK_COUNT && isBossDay(run)) {
    run.phase = 'won';
    return run;
  }
  run.shop = { rerolls: 0, shelf: [], packs: [], voucher: run.weekPlan.voucher };
  stockShelf(run);
  run.shop.packs = Array.from({ length: ECONOMY.packSlots }, () => ({ pack: weighted(run.rng, PACKS.map((p) => [p.id, p.weight])) }));
  run.phase = 'shop';
  return run;
}

// ---------- consumables ----------

/** Why consumable `slot` can't be used with these queue indices now, or null. */
export function useProblem(run, slot, indices = []) {
  const id = run.consumables[slot];
  if (!id) return 'Nothing in that slot';
  const c = CONSUMABLE_BY_ID[id];
  if (c.cards) {
    if (run.phase !== 'day' || run.day.status !== 'playing') return 'Use it during a day, on cards in your queue';
    const [min, max] = c.cards;
    if (indices.length < min || indices.length > max) return min === max ? `Select ${min} card${min > 1 ? 's' : ''}` : `Select ${min} to ${max} cards`;
    if (indices.some((i) => !run.day.queue[i])) return 'No card there';
  }
  if (!['day', 'shop', 'select'].includes(run.phase)) return 'Not now';
  return null;
}

export function useConsumable(run0, slot, indices = []) {
  const problem = useProblem(run0, slot, indices);
  if (problem) fail(problem);
  const run = clone(run0);
  const c = CONSUMABLE_BY_ID[run.consumables[slot]];
  const err = applyConsumable(run, c, indices);
  if (err) fail(err);
  run.consumables.splice(slot, 1);
  record(run, 'use', slot, indices);
  return run;
}

function applyConsumable(run, c, indices) {
  const day = run.day;
  const cards = day ? indices.map((i) => day.queue[i]) : [];
  const env = {
    run,
    day,
    cards,
    rng: run.rng,
    pick: (rng, list) => pick(rng, list),
    newCard: (card) => {
      card.id = `${card.id.split('#')[0]}#${run.nextId++}`;
      delete card.faceDown;
      delete card.stuck;
      day.discard.push(card);
    },
    destroy: (card) => {
      day.queue = day.queue.filter((x) => x !== card);
      day.broken.push(card);
    },
    addMascot: (rarity) => {
      if (!hasMascotRoom(run)) return;
      run.mascots.push(newMascot(run, rarity));
    },
  };
  if (c.id === 'talentScout' && !hasMascotRoom(run)) return 'No free mascot slot';
  const err = c.apply(env);
  if (err) return err;
  if (day) {
    // Keep the day's copies of run-level state in step.
    day.mascots = run.mascots;
    day.comboLevels = { ...run.comboLevels };
    day.tickets = run.tickets;
    if (c.id === 'demolish') while (day.queue.length < day.queueSize && day.drawPile.length) day.queue.push(day.drawPile.shift());
  }
  return null;
}

// ---------- the Gift Shop ----------

function newMascot(run, rarity, exclude = []) {
  const owned = new Set([...run.mascots.map((m) => m.id), ...exclude]);
  let pool = MASCOTS.filter((m) => m.rarity === rarity && !owned.has(m.id));
  if (!pool.length) pool = MASCOTS.filter((m) => m.rarity === rarity);
  const def = pick(run.rng, pool);
  const [lo, hi] = RARITIES[rarity].price;
  return makeMascot(def.id, { price: randInt(run.rng, 'shop', lo, hi) });
}

function rollRarity(run) {
  return weighted(
    run.rng,
    Object.entries(RARITIES)
      .filter(([, r]) => r.odds > 0)
      .map(([k, r]) => [k, r.odds]),
  );
}

function availablePlans(run) {
  return PLANS.filter((p) => !p.secret || run.stats.combos[p.combo]);
}

function rollShelfItem(run, exclude) {
  const kind = weighted(run.rng, Object.entries(SHELF_WEIGHTS));
  if (kind === 'mascot') {
    const m = newMascot(run, rollRarity(run), exclude);
    // Crowd Level 6+: some arrive Rented, for 1 Ticket, and leave after a few days.
    const rentals = crowdOf(run).rentals;
    if (rentals && rand(run.rng, 'shop') < rentals) {
      m.rented = RENTAL_DAYS;
      m.price = 1;
      return { kind, mascot: m, price: 1 };
    }
    return { kind, mascot: m, price: priceOf(run, m.price) };
  }
  const id = kind === 'plan' ? pick(run.rng, availablePlans(run)).id : pick(run.rng, BLUEPRINTS).id;
  return { kind, id, price: priceOf(run, PRICES[kind]) };
}

function stockShelf(run) {
  const n = ECONOMY.shelfSlots + voucherSum(run, 'shelf');
  run.shop.shelf = [];
  for (let i = 0; i < n; i++) {
    const exclude = run.shop.shelf.filter((s) => s.mascot).map((s) => s.mascot.id);
    run.shop.shelf.push(rollShelfItem(run, exclude));
  }
}

const inShop = (run) => run.phase === 'shop' || fail('The Gift Shop is closed');

export function reroll(run0) {
  inShop(run0);
  const cost = rerollCost(run0);
  if (run0.tickets < cost) fail('Not enough Tickets');
  const run = clone(run0);
  run.tickets -= cost;
  run.shop.rerolls += 1;
  stockShelf(run);
  record(run, 'reroll');
  return run;
}

/** Why the shelf item / pack / voucher can't be bought, or null. what: 'shelf' | 'pack' | 'voucher'. */
export function buyProblem(run, what, i = 0) {
  if (run.phase !== 'shop') return 'The Gift Shop is closed';
  const item = what === 'shelf' ? run.shop.shelf[i] : what === 'pack' ? run.shop.packs[i] : run.shop.voucher && { voucher: run.shop.voucher };
  if (!item || item.sold) return 'Sold out';
  const price = what === 'shelf' ? item.price : what === 'pack' ? priceOf(run, PACK_BY_ID[item.pack].price) : priceOf(run, VOUCHER_BY_ID[item.voucher].price);
  if (run.tickets < price) return 'Not enough Tickets';
  if (what === 'shelf' && item.kind === 'mascot' && !hasMascotRoom(run)) return 'No free mascot slot';
  if (what === 'shelf' && item.kind !== 'mascot' && run.consumables.length >= ECONOMY.consumableSlots) return 'No free consumable slot';
  return null;
}

export function buy(run0, what, i = 0) {
  const problem = buyProblem(run0, what, i);
  if (problem) fail(problem);
  const run = clone(run0);
  if (what === 'shelf') {
    const item = run.shop.shelf[i];
    run.tickets -= item.price;
    item.sold = true;
    if (item.kind === 'mascot') {
      run.mascots.push(item.mascot);
      run.stats.mascotsBought[item.mascot.id] = (run.stats.mascotsBought[item.mascot.id] ?? 0) + 1;
    } else run.consumables.push(item.id);
  } else if (what === 'pack') {
    const item = run.shop.packs[i];
    run.tickets -= priceOf(run, PACK_BY_ID[item.pack].price);
    item.sold = true;
    openPackInto(run, item.pack, 'shop');
  } else {
    run.tickets -= priceOf(run, VOUCHER_BY_ID[run.shop.voucher].price);
    run.vouchers.push(run.shop.voucher);
    run.shop.voucher = null;
    run.weekPlan.voucher = null;
    if (VOUCHER_BY_ID[run.vouchers.at(-1)].shelf) run.shop.shelf.push(rollShelfItem(run, []));
  }
  record(run, 'buy', what, i);
  return run;
}

export function sellMascot(run0, i) {
  if (!['shop', 'select'].includes(run0.phase)) fail('Sell mascots in the Gift Shop');
  if (!run0.mascots[i]) fail('No mascot there');
  const run = clone(run0);
  const [m] = run.mascots.splice(i, 1);
  run.tickets += sellValue(m);
  record(run, 'sell', i);
  return run;
}

export function discardConsumable(run0, slot) {
  if (!run0.consumables[slot]) fail('Nothing in that slot');
  const run = clone(run0);
  run.consumables.splice(slot, 1);
  record(run, 'discard', slot);
  return run;
}

export function moveMascot(run0, from, to) {
  if (!run0.mascots[from] || to < 0 || to >= run0.mascots.length) fail('No mascot there');
  if (run0.phase === 'day' && run0.day.status !== 'playing') fail('Not now');
  const run = clone(run0);
  const [m] = run.mascots.splice(from, 1);
  run.mascots.splice(to, 0, m);
  if (run.day) run.day.mascots = run.mascots;
  record(run, 'move', from, to);
  return run;
}

export function leaveShop(run0) {
  inShop(run0);
  const run = clone(run0);
  run.shop = null;
  record(run, 'leave');
  advanceDay(run);
  return run;
}

// ---------- Souvenir Packs ----------

function rideCard(run) {
  const land = pick(run.rng, LAND_IDS, 'packs');
  const card = makeCard(randInt(run.rng, 'packs', 2, 14), land);
  card.id = `${card.id}#${run.nextId++}`;
  if (rand(run.rng, 'packs') < RIDE_PACK_EXTRAS.enhancement) card.enhancement = pick(run.rng, Object.keys(ENHANCEMENTS), 'packs');
  if (rand(run.rng, 'packs') < RIDE_PACK_EXTRAS.edition) card.edition = pick(run.rng, Object.keys(EDITIONS).filter((e) => !EDITIONS[e].mascotOnly), 'packs');
  if (rand(run.rng, 'packs') < RIDE_PACK_EXTRAS.stamp) card.stamp = pick(run.rng, Object.keys(STAMPS), 'packs');
  return card;
}

function openPackInto(run, packId, back) {
  const pack = PACK_BY_ID[packId];
  const choices = [];
  const taken = new Set();
  for (let i = 0; i < pack.choices; i++) {
    if (pack.kind === 'ride') choices.push({ card: rideCard(run) });
    else if (pack.kind === 'mascot') {
      const m = newMascot(run, rollRarity(run), [...taken]);
      taken.add(m.id);
      choices.push({ mascot: m });
    } else {
      const pool = (pack.kind === 'blueprint' ? BLUEPRINTS : pack.kind === 'plan' ? availablePlans(run) : FIREWORKS).filter((c) => !taken.has(c.id));
      const c = pick(run.rng, pool.length ? pool : BLUEPRINTS, 'packs');
      taken.add(c.id);
      choices.push({ id: c.id });
    }
  }
  run.pack = { pack: packId, choices, back };
  run.phase = 'pack';
}

/** Why pack choice i can't be taken, or null. */
export function packProblem(run, i) {
  if (run.phase !== 'pack') return 'No pack open';
  const ch = run.pack.choices[i];
  if (!ch) return 'No choice there';
  if (ch.mascot && !hasMascotRoom(run)) return 'No free mascot slot';
  if (ch.id) {
    const c = CONSUMABLE_BY_ID[ch.id];
    if (c.kind !== 'plan' && run.consumables.length >= ECONOMY.consumableSlots) return 'No free consumable slot';
  }
  return null;
}

export function choosePack(run0, i) {
  const problem = packProblem(run0, i);
  if (problem) fail(problem);
  const run = clone(run0);
  const ch = run.pack.choices[i];
  if (ch.card) run.deck.push(ch.card);
  else if (ch.mascot) {
    run.mascots.push(ch.mascot);
    run.stats.mascotsBought[ch.mascot.id] = (run.stats.mascotsBought[ch.mascot.id] ?? 0) + 1;
  } else if (CONSUMABLE_BY_ID[ch.id].kind === 'plan') applyConsumable(run, CONSUMABLE_BY_ID[ch.id], []);
  else run.consumables.push(ch.id);
  run.phase = run.pack.back;
  run.pack = null;
  record(run, 'choose', i);
  return run;
}

export function skipPack(run0) {
  if (run0.phase !== 'pack') fail('No pack open');
  const run = clone(run0);
  run.phase = run.pack.back;
  run.pack = null;
  record(run, 'skipPack');
  return run;
}

// ---------- replay ----------

const ACTIONS = {
  start: (r) => startDay(r),
  skip: (r) => skipDay(r),
  play: (r, idx) => play(r, idx).run,
  close: (r, idx) => close(r, idx),
  collect: (r) => collectPayout(r),
  use: (r, slot, idx) => useConsumable(r, slot, idx),
  reroll: (r) => reroll(r),
  buy: (r, what, i) => buy(r, what, i),
  sell: (r, i) => sellMascot(r, i),
  discard: (r, slot) => discardConsumable(r, slot),
  move: (r, a, b) => moveMascot(r, a, b),
  leave: (r) => leaveShop(r),
  choose: (r, i) => choosePack(r, i),
  skipPack: (r) => skipPack(r),
};

/** Rebuilds a run from its seed and move log (the daily run's score check). */
export function replayRun(options, log) {
  let run = createRun(options);
  for (const [move, ...args] of log) run = ACTIONS[move](run, ...args);
  return run;
}

export const comboName = (id) => COMBO_BY_ID[id].name;
