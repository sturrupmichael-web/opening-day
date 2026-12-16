// Starting parks: deck variants unlocked by winning runs. They add variety, never power.
// Each park builds its deck and can change a run's rules:
//   startTickets    added to the starting Tickets
//   priceBonus      added to every Gift Shop price
//   showtimes       added to every day's Showtimes
//   mascotSlots     added to mascot slots
//   targetScale     multiplies every day's target
//   mascots         mascots you start with
// `unlock` says how to earn it; profile.js checks it against finished runs.

import { classicDeck, makeCard, LAND_IDS, RANKS } from './rides.js';

/** Gives every card a unique id (parks with repeated cards need it). */
function numbered(cards) {
  const seen = {};
  return cards.map((c) => {
    const n = (seen[c.id] = (seen[c.id] ?? 0) + 1);
    return n === 1 ? c : { ...c, id: `${c.id}#p${n}` };
  });
}

export const PARKS = [
  {
    id: 'classic',
    name: 'Classic Park',
    text: 'The standard 52 rides',
    unlockText: 'Open from the start',
    deck: () => classicDeck(),
  },
  {
    id: 'waterpark',
    name: 'Waterpark',
    text: 'Half the deck is Splash Cove. Start with a Rain Poncho',
    unlockText: 'Win a run',
    unlock: (r) => r.won,
    // Every third card from the other lands becomes a Splash Cove ride: 13 + 13 = 26.
    deck: () => {
      let n = 0;
      return numbered(classicDeck().map((c) => (c.land !== 'splash' && n++ % 3 === 0 ? makeCard(c.rank, 'splash') : c)));
    },
    mascots: ['rainPoncho'],
  },
  {
    id: 'haunt',
    name: 'Haunt Park',
    text: 'Midnight Row only, every ride has Night Lights. −1 Showtime',
    unlockText: 'Win with Night Owl',
    unlock: (r) => r.won && r.mascots.includes('nightOwl'),
    deck: () => numbered(LAND_IDS.flatMap(() => RANKS.map(({ rank }) => makeCard(rank, 'midnight', { enhancement: 'nightLights' })))),
    showtimes: -1,
  },
  {
    id: 'boardwalk',
    name: 'Boardwalk Pier',
    text: '+10 starting Tickets, but Gift Shop prices +1',
    unlockText: 'Reach week 6',
    unlock: (r) => r.week >= 6,
    deck: () => classicDeck(),
    startTickets: 10,
    priceBonus: 1,
  },
  {
    id: 'kiddie',
    name: 'Kiddie Land',
    text: 'No headliners. +1 mascot slot',
    unlockText: 'Win on Crowd Level 2',
    unlock: (r) => r.won && r.crowd >= 2,
    deck: () => classicDeck().filter((c) => c.rank < 11 || c.rank > 13),
    mascotSlots: 1,
  },
  {
    id: 'megaresort',
    name: 'Megaresort',
    text: 'Two extra copies of every Flagship. Targets ×1.25',
    unlockText: 'Win on Crowd Level 4',
    unlock: (r) => r.won && r.crowd >= 4,
    deck: () => numbered([...classicDeck(), ...LAND_IDS.flatMap((l) => [makeCard(14, l), makeCard(14, l)])]),
    targetScale: 1.25,
  },
];

export const PARK_BY_ID = Object.fromEntries(PARKS.map((p) => [p.id, p]));
