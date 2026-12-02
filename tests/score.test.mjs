// Scoring without mascots: base values, card Guests, enhancements, editions, stamps,
// levels, boss debuffs, and the steps list the animation replays.

import { score } from '../src/engine/score.js';
import { assert, assertEq, c, hand } from './harness.mjs';

const pair7 = (first = {}, second = {}) => [c('7T', first), c('2S'), c('7S', second)];

export const tests = [
  ['Twin Rides: (10 + 7 + 7) × 2 = 48', () => assertEq(score(pair7()).total, 48)],
  ['Parade Route: (30 + 5+6+7+8+9) × 4 = 260', () => assertEq(score(hand('5T 6S 7B 8M 9T')).total, 260)],
  ['Flagship counts 11 Guests: (30 + 11+2+3+4+5) × 4 = 220', () => assertEq(score(hand('FT 2S 3B 4M 5T')).total, 220)],
  ['headliners count 10 Guests: (5 + 10) × 1 = 15', () => assertEq(score(hand('2T 5S 9B IM 3T')).total, 15)],
  ['combo levels: Parade Route level 2 is 60 / 7', () => {
    const r = score(hand('5T 6S 7B 8M 9T'), { comboLevels: { paradeRoute: 2 } });
    assertEq(r.total, (60 + 35) * 7);
  }],
  ['Neon: +4 Thrill', () => assertEq(score(pair7({ enhancement: 'neon' })).total, 24 * 6)],
  ['VIP: ×1.5 Thrill when that card scores', () => assertEq(score(pair7({ enhancement: 'vip' })).total, 24 * 3)],
  ['Concrete: +50 Guests', () => assertEq(score([...pair7(), c('9M', { enhancement: 'concrete' })]).total, 74 * 2)],
  ['Fast Lane scores twice', () => assertEq(score(pair7({ enhancement: 'fastLane' })).total, 31 * 2)],
  ['Holo edition: +50 Guests', () => assertEq(score(pair7({ edition: 'holo' })).total, 74 * 2)],
  ['Night Lights edition: +10 Thrill', () => assertEq(score(pair7({ edition: 'nightLights' })).total, 24 * 12)],
  ['Prism edition: ×1.5 Thrill', () => assertEq(score(pair7({ edition: 'prism' })).total, 24 * 3)],
  ['Red stamp re-triggers the card', () => assertEq(score(pair7({ stamp: 'red' })).total, 31 * 2)],
  ['Red stamp re-triggers enhancements too', () => assertEq(score(pair7({ stamp: 'red', enhancement: 'neon' })).total, 31 * 10)],
  ['Gold stamp pays 3 Tickets each time it scores', () => {
    assertEq(score(pair7({ stamp: 'gold' })).tickets, 3);
    assertEq(score(pair7({ stamp: 'gold', enhancement: 'fastLane' })).tickets, 6);
  }],
  ['a kicker with an enhancement does not score', () => {
    const r = score([c('7T'), c('2S', { enhancement: 'neon' }), c('7S')]);
    assertEq(r.total, 48);
  }],
  ['debuffed land does not score but still makes the combo', () => {
    const r = score(pair7(), { debuffedLands: ['splash'] });
    assertEq(r.combo, 'twinRides');
    assertEq(r.total, 17 * 2);
    assert(r.steps.some((s) => s.op === 'debuffed'), 'no debuffed step');
  }],
  ['steps: a base step, then one pop per effect, with running totals', () => {
    const r = score(pair7({ enhancement: 'neon' }));
    assertEq(r.steps.map((s) => [s.source.kind, s.op, s.amount]), [
      ['combo', 'base', null],
      ['card', 'guests', 7],
      ['card', 'thrill', 4],
      ['card', 'guests', 7],
    ]);
    const last = r.steps.at(-1);
    assertEq([last.guests, last.thrill], [r.guests, r.thrill]);
  }],
  ['onFire when one hand reaches the target', () => {
    assert(score(pair7(), { target: 48 }).onFire);
    assert(!score(pair7(), { target: 49 }).onFire);
  }],
  ['score never changes its inputs', () => {
    const cards = pair7({ enhancement: 'neon', stamp: 'red' });
    const state = { mascots: [{ id: 'churroCart', state: { guests: 60 } }], comboLevels: { twinRides: 2 } };
    const before = JSON.stringify([cards, state]);
    score(cards, state);
    assertEq(JSON.stringify([cards, state]), before);
  }],
];
