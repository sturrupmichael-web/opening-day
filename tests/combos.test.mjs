// Every park combo, plus the edge cases: Flagship-low straights, Animatronic,
// Concrete, which cards score, and the "contains" flags mascots read.

import { findCombo } from '../src/engine/combos.js';
import { assert, assertEq, c, hand } from './harness.mjs';

const combo = (codes) => findCombo(hand(codes)).id;

export const tests = [
  ['Single Ride: only the highest card scores', () => {
    const r = findCombo(hand('2T 5S 9B IM 3T'));
    assertEq(r.id, 'singleRide');
    assertEq(r.scoring, [3]);
  }],
  ['Single Ride from one card', () => assertEq(findCombo(hand('4M')).scoring, [0])],
  ['Twin Rides: the pair scores, kickers do not', () => {
    const r = findCombo(hand('7T 2S 7S 4B 9M'));
    assertEq(r.id, 'twinRides');
    assertEq(r.scoring, [0, 2]);
  }],
  ['Double Feature scores both pairs', () => {
    const r = findCombo(hand('7T 2S 7S 2B 9M'));
    assertEq(r.id, 'doubleFeature');
    assertEq(r.scoring, [0, 1, 2, 3]);
  }],
  ['Ride Cluster', () => assertEq(combo('7T 7S 7B 2M 9M'), 'rideCluster')],
  ['Parade Route', () => assertEq(combo('5T 6S 7B 8M 9T'), 'paradeRoute')],
  ['Parade Route with the Flagship low', () => assertEq(combo('FT 2S 3B 4M 5T'), 'paradeRoute')],
  ['Parade Route with the Flagship high', () => assertEq(combo('10T OS SB IM FT'), 'paradeRoute')],
  ['no wrap-around straight', () => assertEq(combo('IT FS 2B 3M 4T'), 'singleRide')],
  ['four cards are not a Parade Route', () => assertEq(combo('5T 6S 7B 8M'), 'singleRide')],
  ['Themed Land', () => assertEq(combo('2S 4S 6S 8S 10S'), 'themedLand')],
  ['Sold Out', () => assertEq(combo('7T 7S 7B 2M 2T'), 'soldOut')],
  ['Ride Quad: only the four score', () => {
    const r = findCombo(hand('9M 7T 7S 7B 7M'));
    assertEq(r.id, 'rideQuad');
    assertEq(r.scoring, [1, 2, 3, 4]);
  }],
  ['Grand Tour', () => assertEq(combo('5T 6T 7T 8T 9T'), 'grandTour')],
  ['Mega-Ride (secret)', () => assertEq(combo('7T 7S 7B 7M 7T'), 'megaRide')],
  ['Land Takeover (secret)', () => assertEq(combo('7T 7T 7T 2T 2T'), 'landTakeover')],
  ['Opening Ceremony (secret)', () => assertEq(combo('7T 7T 7T 7T 7T'), 'openingCeremony')],
  ['Animatronic counts as every land', () => {
    const cards = [...hand('2S 4S 6S 8S'), c('10T', { enhancement: 'animatronic' })];
    assertEq(findCombo(cards).id, 'themedLand');
  }],
  ['Concrete always scores but never forms a combo', () => {
    const cards = [c('7T'), c('7S'), c('9M', { enhancement: 'concrete' })];
    const r = findCombo(cards);
    assertEq(r.id, 'twinRides');
    assertEq(r.scoring, [0, 1, 2]);
  }],
  ['Concrete does not complete a flush or straight', () => {
    const cards = [...hand('2S 3S 4S 5S'), c('6S', { enhancement: 'concrete' })];
    assertEq(findCombo(cards).id, 'singleRide');
  }],
  ['a hand of only Concrete is a Single Ride that still scores', () => {
    const r = findCombo([c('2T', { enhancement: 'concrete' })]);
    assertEq(r.id, 'singleRide');
    assertEq(r.scoring, [0]);
  }],
  ['contains flags', () => {
    const r = findCombo(hand('7T 7S 7B 2M 2T'));
    assert(r.contains.pair && r.contains.twoPair && r.contains.three && r.contains.fullHouse, JSON.stringify(r.contains));
    assert(!r.contains.straight && !r.contains.flush && !r.contains.four);
    assert(findCombo(hand('5T 6T 7T 8T 9T')).contains.straight, 'Grand Tour contains a Parade Route');
  }],
];
