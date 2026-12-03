// Every Milestone 1 mascot hook, plus ordering: mascots apply all +Guests, then all
// +Thrill, then ×Thrill, and Park Planner copies its right neighbour.

import { score } from '../src/engine/score.js';
import { createDay, endDay } from '../src/engine/day.js';
import { MASCOTS, makeMascot } from '../data/mascots.js';
import { assert, assertEq, c, hand } from './harness.mjs';

const pair7 = () => [c('7T'), c('2S'), c('7S')]; // Twin Rides, 24 Guests × 2 Thrill
const withM = (cards, ids, extra = {}) => score(cards, { mascots: ids.map((id) => makeMascot(id)), ...extra });

export const tests = [
  ['every mascot has a name, rarity, rules text and a hook', () => {
    for (const m of MASCOTS) {
      assert(m.name && m.rarity && m.text, m.id);
      const passive = m.copiesRight || m.extraShowtimes || m.weatherProof || m.noBreakdowns || m.lostAndFound || m.onWeekEnd;
      assert(m.onCardScored || m.onHandScored || m.retriggers || m.onDayEnd || passive, `${m.id} does nothing`);
    }
    assertEq(MASCOTS.length, 24, 'all 24 launch mascots');
  }],
  ['Ticket Taker: +4 Thrill', () => assertEq(withM(pair7(), ['ticketTaker']).total, 24 * 6)],
  ['Churro Cart: +60 Guests', () => assertEq(withM(pair7(), ['churroCart']).total, 84 * 2)],
  ['Churro Cart: −10 each day, gone at 0', () => {
    let day = createDay({ seed: 1, mascots: [makeMascot('churroCart')] });
    for (let i = 0; i < 5; i++) day = endDay(day).day;
    assertEq(day.mascots[0].state.guests, 10);
    day = endDay(day).day;
    assertEq(day.mascots.length, 0);
  }],
  ['Coaster Nerd: Thrill Peak cards +3 Thrill', () => assertEq(withM(pair7(), ['coasterNerd']).total, 24 * 5)],
  ['Splash Zone, Storyteller, Night Owl match their own land', () => {
    assertEq(withM(pair7(), ['splashZone']).total, 24 * 5);
    assertEq(withM(pair7(), ['storyteller']).total, 48);
    assertEq(withM([c('7M'), c('7B')], ['nightOwl', 'storyteller']).total, 24 * 8);
  }],
  ['land mascots count Animatronic cards', () => assertEq(withM([c('7T', { enhancement: 'animatronic' }), c('7S')], ['nightOwl']).total, 24 * 5)],
  ['Queue Manager: +12 Thrill on a Parade Route (and Grand Tour)', () => {
    assertEq(withM(hand('5T 6S 7B 8M 9T'), ['queueManager']).total, 65 * 16);
    assertEq(withM(pair7(), ['queueManager']).total, 48);
    assertEq(withM(hand('5T 6T 7T 8T 9T'), ['queueManager']).total, 135 * 20);
  }],
  ['Twin Spinners: +8 Thrill if the hand contains a pair', () => {
    assertEq(withM(pair7(), ['twinSpinners']).total, 24 * 10);
    assertEq(withM(hand('7T 7S 7B 2M 2T'), ['twinSpinners']).total, (40 + 25) * 12);
    assertEq(withM(hand('5T 6S 7B 8M 9T'), ['twinSpinners']).total, 260);
  }],
  ['Ride Photographer re-triggers the first scored card only', () => {
    const r = withM(pair7(), ['ridePhotographer']);
    assertEq(r.total, 31 * 2);
    assertEq(r.steps.filter((s) => s.op === 'retrigger').map((s) => s.source.index), [0]);
  }],
  ['Character Greeter: headliners +30 Guests', () => {
    assertEq(withM([c('IT'), c('IS')], ['characterGreeter']).total, (10 + 20 + 60) * 2);
    assertEq(withM([c('FT'), c('FS')], ['characterGreeter']).total, (10 + 22) * 2);
  }],
  ['Fireworks Tech: ×3 on the last Showtime only', () => {
    assertEq(withM(pair7(), ['fireworksTech'], { showtimesLeft: 1 }).total, 24 * 6);
    assertEq(withM(pair7(), ['fireworksTech'], { showtimesLeft: 2 }).total, 48);
  }],
  ['×Thrill comes after every +Thrill, whatever the seat order', () => {
    const a = withM(pair7(), ['fireworksTech', 'ticketTaker'], { showtimesLeft: 1 });
    const b = withM(pair7(), ['ticketTaker', 'fireworksTech'], { showtimesLeft: 1 });
    assertEq(a.total, 24 * 18);
    assertEq(b.total, a.total);
  }],
  ['Park Planner copies the mascot to its right', () => {
    assertEq(withM(pair7(), ['parkPlanner', 'ticketTaker']).total, 24 * 10);
    assertEq(withM(pair7(), ['ticketTaker', 'parkPlanner']).total, 24 * 6, 'nothing to its right');
    assertEq(withM(pair7(), ['parkPlanner', 'ridePhotographer']).total, 38 * 2, 'two re-triggers');
    assertEq(withM(pair7(), ['parkPlanner', 'parkPlanner', 'ticketTaker']).total, 24 * 14, 'chain of planners');
  }],
  ['mascot editions add to that mascot', () => {
    const r = score(pair7(), { mascots: [makeMascot('ticketTaker', { edition: 'holo' })] });
    assertEq(r.total, 74 * 6);
    const p = score(pair7(), { mascots: [makeMascot('ticketTaker', { edition: 'prism' })] });
    assertEq(p.total, 24 * 9);
  }],
  ['broken on purpose: a stacked late-game hand snowballs', () => {
    const cards = hand('7T 7T 7T 7T 7T').map((x, i) => ({ ...x, id: `x${i}`, enhancement: 'vip', stamp: 'red' }));
    const r = withM(cards, ['parkPlanner', 'ridePhotographer', 'coasterNerd', 'ticketTaker', 'fireworksTech'], { showtimesLeft: 1 });
    assert(r.total > 1e6, `only ${r.total}`);
  }],
];

// ---------- the Milestone 3 mascots ----------

import { createDay as makeDay, closeCards as closeDay, playShowtime as playDay } from '../src/engine/day.js';
import { classicDeck as deck52 } from '../data/rides.js';
import { BOSS_BY_ID } from '../data/bosses.js';

export const more = [
  ['Parking Lot: +1 Ticket per 10 held, max 5', () => {
    const day = makeDay({ seed: 1, mascots: [makeMascot('parkingLot')] });
    assertEq(endDay(day, 37).tickets, 3);
    assertEq(endDay(day, 99).tickets, 5);
  }],
  ['Rain Poncho blocks weather debuffs, not others', () => {
    const storm = makeDay({ seed: 1, boss: BOSS_BY_ID.thunderstorm, mascots: [makeMascot('rainPoncho')] });
    assertEq(storm.debuffedLands, []);
    const outage = makeDay({ seed: 1, boss: BOSS_BY_ID.powerOutage, mascots: [makeMascot('rainPoncho')] });
    assertEq(outage.debuffedLands, ['midnight']);
  }],
  ['Season Pass Holder grows on a day won without Closures', () => {
    let day = makeDay({ seed: 1, target: 1, mascots: [makeMascot('seasonPassHolder')] });
    day = playDay(day, [0]).day;
    day = endDay(day).day;
    assertEq(day.mascots[0].state.thrill, 1);
    assertEq(score(pair7(), { mascots: day.mascots }).total, 24 * 3);
    let d2 = makeDay({ seed: 1, target: 1, mascots: [makeMascot('seasonPassHolder')] });
    d2 = playDay(closeDay(d2, [0]), [0]).day;
    assertEq(endDay(d2).day.mascots[0].state.thrill, 0);
  }],
  ['Lift Hill: +2 Thrill per Parade Route card', () => assertEq(withM(hand('5T 6S 7B 8M 9T'), ['liftHill']).total, 65 * 14)],
  ['Lost & Found turns some closed cards into Gold Trim', () => {
    let gold = 0;
    for (let s = 0; s < 200; s++) {
      const d = closeDay(makeDay({ seed: s, mascots: [makeMascot('lostAndFound')] }), [0]);
      if (d.discard[0].enhancement === 'goldTrim') gold++;
    }
    assert(gold > 25 && gold < 80, `${gold} of 200`);
  }],
  ['Haunted Host: Midnight Row headliners ×1.5', () => assertEq(withM([c('IM'), c('IS')], ['hauntedHost']).total, 30 * 3)],
  ['Night Parade grows with every Parade Route this run', () => {
    const straight = hand('5T 6S 7B 8M 9T');
    assertEq(withM(straight, ['nightParade']).total, Math.floor(65 * 4 * 1.25));
    assertEq(withM(straight, ['nightParade'], { stats: { combos: { paradeRoute: 3 } } }).total, 65 * 4 * 2);
    assertEq(withM(pair7(), ['nightParade']).total, 48);
  }],
  ['Mechanic: Fast Lane never breaks', () => {
    for (let s = 0; s < 60; s++) {
      const cards = [c('7T', { enhancement: 'fastLane' }), ...deck52().slice(1)];
      const day = makeDay({ seed: s, deck: cards, queueSize: 52, target: 1e9, mascots: [makeMascot('mechanic')] });
      const i = day.queue.findIndex((x) => x.enhancement === 'fastLane');
      assertEq(playDay(day, [i]).result.broken, []);
    }
  }],
  ['The Founder: ×2 per land played', () => {
    assertEq(withM(pair7(), ['theFounder']).total, 24 * 2 * 4, 'two lands (kicker counts, it was played)');
    assertEq(withM([c('7T'), c('7T')], ['theFounder']).total, 24 * 2 * 2);
  }],
  ['Grand Marshal re-triggers every scored card', () => assertEq(withM(pair7(), ['grandMarshal']).total, 38 * 2)],
  ['Gift Shop: sell value +2 each week', async () => {
    const R = await import('../src/engine/run.js');
    const m = makeMascot('giftShop', { price: 6 });
    MASCOTS.find((x) => x.id === 'giftShop').onWeekEnd(m);
    assertEq(R.sellValue(m), 5);
  }],
  ['Park Planner copies passives (Fast Pass) too', async () => {
    const { sumPassive } = await import('../data/mascots.js');
    assertEq(sumPassive([makeMascot('parkPlanner'), makeMascot('fastPass')], 'extraShowtimes'), 2);
  }],
];
tests.push(...more);
