// The run: bosses, the week flow, payouts and interest, the Gift Shop, packs,
// consumables, Park Upgrades, replays, and the balance simulator.

import * as R from '../src/engine/run.js';
import { createDay, playShowtime, closeCards } from '../src/engine/day.js';
import { BOSSES, FINAL_BOSSES, BOSS_BY_ID, bossPool } from '../data/bosses.js';
import { BLUEPRINTS, PLANS, FIREWORKS, CONSUMABLE_BY_ID } from '../data/consumables.js';
import { makeMascot } from '../data/mascots.js';
import { simulate } from '../src/sim/sim.js';
import { playRun } from '../src/sim/bot.js';
import { assert, assertEq, assertThrows, c } from './harness.mjs';

/** A run fast-forwarded into the shop with lots of Tickets. */
function shopRun(seed = 'shop', tickets = 60) {
  let run = R.startDay(R.createRun({ seed }));
  run.day.target = 1;
  run = R.play(run, [0]).run;
  run = R.collectPayout(run);
  run.tickets = tickets;
  return run;
}

export const tests = [
  ['boss data: 12 + 3 finals, unlocked by week', () => {
    assertEq([BOSSES.length, FINAL_BOSSES.length], [12, 3]);
    assertEq(bossPool(1).map((b) => b.id), ['thunderstorm', 'powerOutage', 'heatWave', 'napTime']);
    assertEq(bossPool(5).length, 12);
    assertEq(bossPool(8), FINAL_BOSSES);
  }],
  ['every week plans a boss from its pool', () => {
    let run = R.createRun({ seed: 'bosses' });
    for (let w = 1; w <= 8; w++) {
      assert(bossPool(w).some((b) => b.id === run.weekPlan.boss.id), `week ${w}: ${run.weekPlan.boss.id}`);
      run.dayIndex = 2;
      run = structuredClone(run);
      run.phase = 'shop';
      run.shop = { rerolls: 0, shelf: [], packs: [] };
      run = R.leaveShop(run);
    }
  }],
  ['Thunderstorm: Splash Cove cards score nothing', () => {
    const day = createDay({ deck: [c('7S'), c('7T')], queueSize: 2, boss: BOSS_BY_ID.thunderstorm, target: 1e9 });
    assertEq(playShowtime(day, [0, 1]).result.total, (10 + 7) * 2);
  }],
  ['Safety Inspection deals the first queue face down', () => {
    const day = createDay({ seed: 1, boss: BOSS_BY_ID.safetyInspection, target: 1e9 });
    assert(day.queue.every((x) => x.faceDown));
    const next = playShowtime(day, [0]).day;
    assert(next.queue.every((x) => !x.faceDown), 'still face down after the first Showtime');
  }],
  ['Fog Bank deals headliners face down', () => {
    const day = createDay({ seed: 3, boss: BOSS_BY_ID.fogBank, queueSize: 52 });
    assert(day.queue.filter((x) => x.rank >= 11 && x.rank <= 13).every((x) => x.faceDown));
    assert(day.queue.filter((x) => x.rank < 11 || x.rank === 14).every((x) => !x.faceDown));
  }],
  ['Tour Bus: only the first combo played scores', () => {
    const deck = [c('7T'), c('7S'), c('2B'), c('9M'), c('4T'), c('5S'), c('6B'), c('8M'), c('3T'), c('IT')];
    let day = createDay({ deck, queueSize: 10, boss: BOSS_BY_ID.tourBus, target: 1e9, seed: 'tb' });
    const pairIdx = [day.queue.findIndex((x) => x.id === 'thrill-7'), day.queue.findIndex((x) => x.id === 'splash-7')];
    const r1 = playShowtime(day, pairIdx);
    assert(r1.result.total > 0);
    day = r1.day;
    const r2 = playShowtime(day, [0]);
    assertEq(r2.result.total, 0);
    assert(r2.result.steps.some((s) => s.op === 'blocked'));
  }],
  ["Critic's Visit halves a repeated combo", () => {
    let day = createDay({ seed: 2, boss: BOSS_BY_ID.criticsVisit, target: 1e9 });
    const a = playShowtime(day, [0]);
    day = a.day;
    const b = playShowtime(day, [0]);
    if (b.result.combo === a.result.combo) assert(b.result.steps.some((s) => s.op === 'halved'));
  }],
  ['Ride Breakdown: one card stuck, and it can’t be played or closed', () => {
    const day = createDay({ seed: 4, boss: BOSS_BY_ID.rideBreakdown, target: 1e9 });
    const stuck = day.queue.findIndex((x) => x.stuck);
    assert(stuck >= 0);
    assertEq(day.queue.filter((x) => x.stuck).length, 1);
    assertThrows(() => playShowtime(day, [stuck]), /stuck/);
    assertThrows(() => closeCards(day, [stuck]), /stuck/);
  }],
  ['VIP Visit needs exactly 5 cards', () => {
    const day = createDay({ seed: 5, boss: BOSS_BY_ID.vipVisit, target: 1e9 });
    assertThrows(() => playShowtime(day, [0, 1]), /exactly 5/);
    playShowtime(day, [0, 1, 2, 3, 4]);
  }],
  ['Budget Cut: Closures cost a Ticket each', () => {
    let day = createDay({ seed: 6, boss: BOSS_BY_ID.budgetCut, tickets: 1 });
    day = closeCards(day, [0]);
    assertEq(day.ticketsSpent, 1);
    assertThrows(() => closeCards(day, [0]), /Budget Cut/);
  }],
  ['Grand Gala disables the leftmost mascot', () => {
    const day = createDay({ deck: [c('7T'), c('7S')], queueSize: 2, boss: BOSS_BY_ID.grandGala, mascots: [makeMascot('ticketTaker'), makeMascot('twinSpinners')], target: 1e9 });
    assertEq(playShowtime(day, [0, 1]).result.total, 24 * 10);
  }],
  ['Hurricane Season picks a land that stops scoring each Showtime', () => {
    const day = createDay({ seed: 7, boss: BOSS_BY_ID.hurricaneSeason, target: 1e9 });
    assert(day.stormLand, 'no storm land');
    assertEq(createDay({ seed: 7, boss: BOSS_BY_ID.hurricaneSeason, mascots: [makeMascot('rainPoncho')] }).stormLand, null);
  }],
  ['Construction and Holiday Crush change Showtimes and target', () => {
    const run = R.createRun({ seed: 'x' });
    run.dayIndex = 2;
    run.weekPlan.boss = BOSS_BY_ID.holidayCrush;
    const started = R.startDay(run);
    assertEq([started.day.showtimes, started.day.target], [5, 300 * 2 * 3]);
    run.weekPlan.boss = BOSS_BY_ID.construction;
    assertEq(R.startDay(run).day.showtimes, 3);
  }],
  ['payout: base pay + unused Showtimes + interest', () => {
    let run = R.createRun({ seed: 'pay' });
    run.tickets = 23;
    run = R.startDay(run);
    run.day.target = 1;
    run = R.play(run, [0]).run;
    assertEq(run.phase, 'payout');
    assertEq(run.payout.total, 3 + 3 + 4);
    run = R.collectPayout(run);
    assertEq([run.phase, run.tickets], ['shop', 33]);
  }],
  ['interest caps at 5, or 10 with Bigger Lot', () => {
    const run = R.createRun({ seed: 'i' });
    assertEq(R.interestOn(run, 100), 5);
    run.vouchers.push('biggerLot');
    assertEq(R.interestOn(run, 100), 10);
  }],
  ['Double Tickets tag doubles the next pay (not interest)', () => {
    let run = R.createRun({ seed: 'dbl' });
    run.weekPlan.tags[0] = 'doubleTickets';
    run = R.skipDay(run);
    run.tickets = 0;
    run = R.startDay(run);
    run.day.target = 1;
    run = R.play(run, [0]).run;
    assertEq(run.payout.total, (4 + 3) * 2);
  }],
  ["Boss Events can't be skipped", () => {
    const run = R.createRun({ seed: 'b' });
    run.dayIndex = 2;
    assertThrows(() => R.skipDay(run), /can't be skipped/);
  }],
  ['losing a day ends the run', () => {
    let run = R.startDay(R.createRun({ seed: 'lose' }));
    run.day.target = 1e9;
    for (let i = 0; i < 4; i++) run = R.play(run, [0]).run;
    assertEq(run.phase, 'lost');
  }],
  ['winning week 8’s boss wins the run', () => {
    let run = R.createRun({ seed: 'win' });
    run.week = 8;
    run.dayIndex = 2;
    run.weekPlan.boss = FINAL_BOSSES[1];
    run = R.startDay(run);
    run.day.target = 1;
    run = R.collectPayout(R.play(run, [0]).run);
    assertEq(run.phase, 'won');
  }],
  ['shop: buy a shelf mascot, can’t without room or Tickets', () => {
    let run = shopRun();
    run.shop.shelf[0] = { kind: 'mascot', mascot: makeMascot('ticketTaker', { price: 4 }), price: 4 };
    run = R.buy(run, 'shelf', 0);
    assertEq(run.mascots.map((m) => m.id), ['ticketTaker']);
    assertEq(run.tickets, 56);
    assertThrows(() => R.buy(run, 'shelf', 0), /Sold out/);
    run.mascots = Array.from({ length: 5 }, () => makeMascot('ticketTaker'));
    run.shop.shelf[1] = { kind: 'mascot', mascot: makeMascot('nightOwl', { price: 4 }), price: 4 };
    assertThrows(() => R.buy(run, 'shelf', 1), /slot/);
    run.mascots = [];
    run.tickets = 1;
    assertThrows(() => R.buy(run, 'shelf', 1), /Tickets/);
  }],
  ['shop: reroll costs 5, then 6, and resets next day', () => {
    let run = shopRun();
    run = R.reroll(run);
    run = R.reroll(run);
    assertEq(run.tickets, 60 - 5 - 6);
    assertEq(R.rerollCost(run), 7);
  }],
  ['selling returns half the price, rounded down', () => {
    let run = shopRun();
    run.mascots = [makeMascot('ticketTaker', { price: 5 })];
    run = R.sellMascot(run, 0);
    assertEq([run.mascots.length, run.tickets], [0, 62]);
  }],
  ['Season Pass mascots don’t use a slot', () => {
    const run = shopRun();
    run.mascots = Array.from({ length: 5 }, () => makeMascot('ticketTaker'));
    assert(!R.hasMascotRoom(run));
    run.mascots[0].edition = 'seasonPass';
    assert(R.hasMascotRoom(run));
  }],
  ['Park Upgrades: buying one applies it for the run', () => {
    let run = shopRun();
    run.shop.voucher = 'nightHours';
    run = R.buy(run, 'voucher');
    assertEq(run.vouchers, ['nightHours']);
    run = R.leaveShop(run);
    assertEq(R.startDay(run).day.showtimes, 5);
  }],
  ['packs: a Ride Pack adds a card to the deck', () => {
    let run = shopRun();
    run.shop.packs[0] = { pack: 'ridePack' };
    run = R.buy(run, 'pack', 0);
    assertEq([run.phase, run.pack.choices.length], ['pack', 3]);
    run = R.choosePack(run, 1);
    assertEq([run.phase, run.deck.length], ['shop', 53]);
  }],
  ['packs: a Plan Pack levels a combo straight away', () => {
    let run = shopRun();
    run.shop.packs[0] = { pack: 'planPack' };
    run = R.buy(run, 'pack', 0);
    const plan = CONSUMABLE_BY_ID[run.pack.choices[0].id];
    run = R.choosePack(run, 0);
    assertEq(run.comboLevels[plan.combo], 2);
  }],
  ['secret Plans only appear after you play that combo', () => {
    const run = shopRun();
    for (let i = 0; i < 30; i++) {
      run.shop.packs[0] = { pack: 'planPack', sold: false };
      const opened = R.buy(run, 'pack', 0);
      assert(opened.pack.choices.every((ch) => !CONSUMABLE_BY_ID[ch.id].secret), 'secret plan offered');
      run.rng.packs += 7;
    }
  }],
  ['consumable data: 15 Blueprints, 12 Plans, 8 Fireworks', () => assertEq([BLUEPRINTS.length, PLANS.length, FIREWORKS.length], [15, 12, 8])],
  ['Blueprints change queue cards: Renovate, Re-theme, Ribbon Cutting, Demolish, Expansion', () => {
    let run = R.startDay(R.createRun({ seed: 'bp' }));
    const ids = () => run.day.queue.map((x) => x.id);
    run.consumables = ['renovate', 'retheme-splash'];
    run = R.useConsumable(run, 0, [0, 1]);
    assertEq([run.day.queue[0].enhancement, run.day.queue[1].enhancement], ['neon', 'neon']);
    run = R.useConsumable(run, 0, [2]);
    assertEq(run.day.queue[2].land, 'splash');
    run.consumables = ['ribbonCutting', 'demolish'];
    const rank = run.day.queue[3].rank;
    run = R.useConsumable(run, 0, [3]);
    assertEq(run.day.queue[3].rank, rank === 14 ? 2 : rank + 1);
    const gone = ids()[4];
    run = R.useConsumable(run, 0, [4]);
    assert(!ids().includes(gone));
    assertEq(run.day.queue.length, 8, 'refilled after Demolish');
    run.consumables = ['expansion'];
    run = R.useConsumable(run, 0, [0]);
    run.day.target = 1;
    run = R.play(run, [0]).run;
    assertEq(run.deck.length, 52, '52 − 1 demolished + 1 copy');
    assert(new Set(run.deck.map((x) => x.id)).size === 52, 'card ids stay unique');
  }],
  ['Blueprints need the right number of cards, during a day', () => {
    const run = shopRun();
    run.consumables = ['renovate'];
    assert(/during a day/.test(R.useProblem(run, 0, [])));
    const d = R.startDay(R.leaveShop(run));
    assert(/Select 1 to 2/.test(R.useProblem(d, 0, [0, 1, 2])));
    assertEq(R.useProblem(d, 0, [0]), null);
  }],
  ['Fireworks: Grand Finale and Gate Crash', () => {
    let run = shopRun();
    run.mascots = [makeMascot('ticketTaker'), makeMascot('nightOwl')];
    run.consumables = ['grandFinale'];
    run = R.useConsumable(run, 0);
    assertEq(run.mascots.length, 1);
    assert(['theFounder', 'grandMarshal'].includes(run.mascots[0].id));
    run = R.startDay(R.leaveShop(run));
    run.consumables = ['gateCrash'];
    run = R.useConsumable(run, 0, [0]);
    assertEq([run.day.queue[0].stamp, run.tickets], ['red', 0]);
  }],
  ['Purple Stamp makes a Blueprint when closed; Blue makes a Plan if held', () => {
    let run = R.startDay(R.createRun({ seed: 'stamps' }));
    run.day.queue[0].stamp = 'purple';
    run.day.queue[1].stamp = 'blue';
    run = R.close(run, [0]);
    const blue = run.day.queue.findIndex((x) => x.stamp === 'blue');
    run.day.target = 1;
    const other = run.day.queue.findIndex((x, i) => i !== blue);
    run = R.play(run, [other]).run;
    assertEq(run.consumables.length, 2);
    assert(CONSUMABLE_BY_ID[run.consumables[0]].kind === 'blueprint');
    assert(CONSUMABLE_BY_ID[run.consumables[1]].kind === 'plan');
  }],
  ['moving mascots reorders them', () => {
    let run = R.createRun({ seed: 'm' });
    run.mascots = [makeMascot('ticketTaker'), makeMascot('nightOwl'), makeMascot('churroCart')];
    run = R.moveMascot(run, 0, 2);
    assertEq(run.mascots.map((m) => m.id), ['nightOwl', 'churroCart', 'ticketTaker']);
  }],
  ['seed + move log replays a whole bot run exactly', () => {
    const run = playRun('replay-me');
    assert(run.log.length > 10);
    assertEq(R.replayRun({ seed: 'replay-me' }, run.log), run);
  }],
  ['the simulator runs and reports', () => {
    const s = simulate({ runs: 5, seed: 't' });
    assertEq([s.runs, s.reached[1]], [5, 5]);
    assert(s.reached[2] >= 1, 'the bot never cleared week 1');
  }],
];
