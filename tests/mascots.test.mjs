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
      assert(m.onCardScored || m.onHandScored || m.retriggers || m.onDayEnd || m.copiesRight, `${m.id} does nothing`);
    }
    assert(MASCOTS.length >= 10, 'Milestone 1 calls for at least 10 mascots');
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
