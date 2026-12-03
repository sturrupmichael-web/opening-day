// A simple bot that plays whole runs, for the balance simulator. It isn't clever, but it
// plays the same way every time, so changes to the data show up as changes in its results.
//
// Day: try every way to play 1–5 cards from the queue and play the best-scoring one,
// unless that clearly won't reach the target in the Showtimes left, in which case it
// Closes the cards that weren't part of that best hand.
// Shop: buys mascots while it has room, levels the combo it plays most, buys an
// upgrade when it can spare the Tickets, and otherwise saves for interest.

import { score } from '../engine/score.js';
import * as R from '../engine/run.js';
import { CONSUMABLE_BY_ID } from '../../data/consumables.js';
import { MASCOT_BY_ID } from '../../data/mascots.js';

const SUBSETS = [];
for (let mask = 1; mask < 1 << 12; mask++) {
  const idx = [];
  for (let i = 0; i < 12; i++) if (mask & (1 << i)) idx.push(i);
  if (idx.length <= 5) SUBSETS.push(idx);
}

/** Best playable subset of queue indices and its total. */
export function bestPlay(day) {
  const n = day.queue.length;
  let best = null;
  for (const idx of SUBSETS) {
    if (idx[idx.length - 1] >= n) continue;
    if (idx.some((i) => day.queue[i].stuck)) continue;
    if (day.boss?.exactlyFive && R.playProblem(day, idx)) continue;
    const played = idx.map((i) => day.queue[i]);
    const r = score(played, {
      mascots: day.mascots,
      comboLevels: day.comboLevels,
      showtimesLeft: day.showtimesLeft,
      debuffedLands: day.stormLand ? [...day.debuffedLands, day.stormLand] : day.debuffedLands,
      disabledMascots: day.boss?.disableLeftMascot ? [0] : [],
      stats: day.stats,
    });
    let total = r.total;
    if (day.boss?.oneCombo && day.combosToday.length && r.combo !== day.combosToday[0]) total = 0;
    if (day.boss?.repeatHalf && day.combosToday.includes(r.combo)) total = Math.floor(total / 2);
    if (!best || total > best.total) best = { idx, total, combo: r.combo };
  }
  return best;
}

function favouriteCombo(run) {
  const entries = Object.entries(run.stats.combos);
  return entries.length ? entries.sort((a, b) => b[1] - a[1])[0][0] : 'twinRides';
}

/** Uses whatever consumables make sense right now. */
function useConsumables(run) {
  for (let slot = run.consumables.length - 1; slot >= 0; slot--) {
    const c = CONSUMABLE_BY_ID[run.consumables[slot]];
    let idx = [];
    if (c.cards) {
      if (run.phase !== 'day') continue;
      const best = bestPlay(run.day);
      const ranked = run.day.queue.map((card, i) => i).sort((a, b) => run.day.queue[a].rank - run.day.queue[b].rank);
      if (c.id === 'demolish') idx = ranked.filter((i) => !best.idx.includes(i)).slice(0, 2);
      else if (c.id.startsWith('retheme')) idx = best.idx.slice(0, 3);
      else idx = best.idx.slice(0, c.cards[1]);
      if (idx.length < c.cards[0]) continue;
    } else if (c.kind === 'plan' || c.id === 'ticketBooth' || c.id === 'talentScout' || c.kind === 'fireworks') {
      if (!['shop', 'select'].includes(run.phase)) continue;
    }
    if (R.useProblem(run, slot, idx)) {
      if (!c.cards) run = R.discardConsumable(run, slot);
      continue;
    }
    try {
      run = R.useConsumable(run, slot, idx);
    } catch {
      run = R.discardConsumable(run, slot);
    }
  }
  return run;
}

/** Cards worth keeping when Closing: the best hand, any pairs, and a flush draw. */
function keepers(d, best) {
  const keep = new Set(best.idx);
  const byRank = {};
  const byLand = {};
  d.queue.forEach((c, i) => {
    if (c.enhancement === 'concrete') return keep.add(i);
    (byRank[c.rank] ??= []).push(i);
    (byLand[c.enhancement === 'animatronic' ? 'any' : c.land] ??= []).push(i);
  });
  for (const g of Object.values(byRank)) if (g.length >= 2) g.forEach((i) => keep.add(i));
  const lands = Object.entries(byLand).filter(([l]) => l !== 'any').sort((a, b) => b[1].length - a[1].length);
  if (lands.length && lands[0][1].length + (byLand.any?.length ?? 0) >= 3) {
    keep.clear();
    [...lands[0][1], ...(byLand.any ?? [])].forEach((i) => keep.add(i));
  }
  return keep;
}

function playDay(run) {
  run = useConsumables(run);
  while (run.phase === 'day') {
    const d = run.day;
    const best = bestPlay(d);
    const remaining = d.target - d.attendance;
    const worthClosing = best.total * d.showtimesLeft < remaining && d.showtimesLeft > 1;
    const toClose = d.queue
      .map((c, i) => i)
      .filter((i) => !keepers(d, best).has(i) && !d.queue[i].stuck)
      .sort((a, b) => d.queue[a].rank - d.queue[b].rank)
      .slice(0, 5);
    if (worthClosing && toClose.length && !R.closeProblem(d, toClose)) run = R.close(run, toClose);
    else run = R.play(run, best.idx).run;
  }
  return run;
}

const RARITY_RANK = { legendary: 4, rare: 3, uncommon: 2, common: 1 };

function shop(run) {
  run = useConsumables(run);
  for (let guard = 0; guard < 20 && run.phase === 'shop'; guard++) {
    const rank = (item) => (item.mascot ? RARITY_RANK[MASCOT_BY_ID[item.mascot.id].rarity] : 0);
    const shelf = run.shop.shelf
      .map((item, i) => ({ item, i }))
      .filter(({ item }) => !item.sold)
      .sort((a, b) => rank(b.item) - rank(a.item));
    let bought = false;
    for (const { item, i } of shelf) {
      // Full of mascots? Swap the weakest for a rarer one.
      if (item.mascot && !R.hasMascotRoom(run) && run.mascots.length) {
        const weakest = run.mascots.map((m, k) => k).sort((a, b) => RARITY_RANK[MASCOT_BY_ID[run.mascots[a].id].rarity] - RARITY_RANK[MASCOT_BY_ID[run.mascots[b].id].rarity])[0];
        const better = rank(item) > RARITY_RANK[MASCOT_BY_ID[run.mascots[weakest].id].rarity];
        if (better && run.tickets + R.sellValue(run.mascots[weakest]) >= item.price) run = R.sellMascot(run, weakest);
      }
      if (R.buyProblem(run, 'shelf', i)) continue;
      const wanted = item.kind === 'mascot' || (item.kind === 'plan' && CONSUMABLE_BY_ID[item.id].combo === favouriteCombo(run));
      if (!wanted) continue;
      run = R.buy(run, 'shelf', i);
      bought = true;
      break;
    }
    if (!bought && run.shop.voucher && !R.buyProblem(run, 'voucher') && run.tickets >= 18) {
      run = R.buy(run, 'voucher');
      bought = true;
    }
    if (!bought) {
      const p = run.shop.packs.findIndex((pk, i) => !pk.sold && !R.buyProblem(run, 'pack', i));
      if (p >= 0 && run.tickets >= 12) {
        run = R.buy(run, 'pack', p);
        run = choose(run);
        bought = true;
      }
    }
    run = useConsumables(run);
    if (!bought) break;
  }
  if (run.phase === 'shop') run = R.leaveShop(run);
  return run;
}

function choose(run) {
  if (run.phase !== 'pack') return run;
  const i = run.pack.choices.findIndex((ch, k) => !R.packProblem(run, k) && (!ch.card || ch.card.enhancement || ch.card.rank >= 10));
  return i >= 0 ? R.choosePack(run, i) : R.skipPack(run);
}

/** Plays a whole run. Returns the finished run. */
export function playRun(seed, options = {}) {
  let run = R.createRun({ seed, ...options });
  for (let guard = 0; guard < 2000; guard++) {
    if (run.phase === 'select') run = R.startDay(run);
    else if (run.phase === 'day') run = playDay(run);
    else if (run.phase === 'payout') run = R.collectPayout(run);
    else if (run.phase === 'shop') run = shop(run);
    else if (run.phase === 'pack') run = choose(run);
    else break;
  }
  return run;
}
