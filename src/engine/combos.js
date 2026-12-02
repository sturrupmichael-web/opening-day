// Finds the best park combo in a set of played cards.
//
// Rules:
// - Concrete cards have no rank or land: they never form a combo but always score.
// - Animatronic cards count as every land (for Themed Land and its relatives).
// - Straights and flushes need all 5 cards. The Flagship (ace) plays high or low
//   (Flagship-2-3-4-5 is a Parade Route).
// - Only the cards that make the combo score, plus every Concrete card. Single Ride
//   scores just the highest card.

import { LAND_IDS } from '../../data/rides.js';

const isConcrete = (c) => c.enhancement === 'concrete';
const landsOf = (c) => (c.enhancement === 'animatronic' ? LAND_IDS : isConcrete(c) ? [] : [c.land]);

function flushLand(cards) {
  if (cards.length < 5) return null;
  return LAND_IDS.find((land) => cards.every((c) => landsOf(c).includes(land))) ?? null;
}

function isStraight(cards) {
  if (cards.length < 5) return false;
  const ranks = [...new Set(cards.map((c) => c.rank))].sort((a, b) => a - b);
  if (ranks.length < 5) return false;
  if (ranks[4] - ranks[0] === 4) return true;
  return ranks.join() === '2,3,4,5,14';
}

/**
 * @param played cards in play order (up to 5)
 * @returns { id, scoring: indices into played (in play order), contains: {...} }
 *   `contains` says which smaller combos are inside the hand, for mascots like
 *   Twin Spinners ("contains a pair").
 */
export function findCombo(played) {
  const ranked = played.map((c, i) => ({ c, i })).filter(({ c }) => !isConcrete(c));
  const byRank = new Map();
  for (const x of ranked) byRank.set(x.c.rank, [...(byRank.get(x.c.rank) ?? []), x]);
  const groups = [...byRank.values()].sort((a, b) => b.length - a.length || b[0].c.rank - a[0].c.rank);
  const sizes = groups.map((g) => g.length);

  const flush = flushLand(ranked.map((x) => x.c)) !== null && ranked.length === 5;
  const straight = ranked.length === 5 && isStraight(ranked.map((x) => x.c));
  const five = sizes[0] === 5;
  const four = sizes[0] >= 4;
  const three = sizes[0] >= 3;
  const fullHouse = sizes[0] === 3 && sizes[1] === 2;
  const twoPair = sizes[0] >= 2 && sizes[1] >= 2;
  const pair = sizes[0] >= 2;

  const contains = { pair, twoPair, three, straight, flush, fullHouse, four, five };
  const all = ranked.map((x) => x.i);
  const take = (n) => groups.slice(0, n).flat().map((x) => x.i);

  let id;
  let scoring;
  if (five && flush) [id, scoring] = ['openingCeremony', all];
  else if (fullHouse && flush) [id, scoring] = ['landTakeover', all];
  else if (five) [id, scoring] = ['megaRide', all];
  else if (straight && flush) [id, scoring] = ['grandTour', all];
  else if (four) [id, scoring] = ['rideQuad', take(1)];
  else if (fullHouse) [id, scoring] = ['soldOut', all];
  else if (flush) [id, scoring] = ['themedLand', all];
  else if (straight) [id, scoring] = ['paradeRoute', all];
  else if (three) [id, scoring] = ['rideCluster', take(1)];
  else if (twoPair) [id, scoring] = ['doubleFeature', take(2)];
  else if (pair) [id, scoring] = ['twinRides', take(1)];
  else [id, scoring] = ['singleRide', groups.length ? take(1) : []];

  // Concrete always scores.
  const concrete = played.map((c, i) => (isConcrete(c) ? i : -1)).filter((i) => i >= 0);
  scoring = [...new Set([...scoring, ...concrete])].sort((a, b) => a - b);
  return { id, scoring, contains };
}
