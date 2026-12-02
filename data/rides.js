// The ride deck: a standard 52-card deck where every card is a ride.
// Suits are the park's four lands; ranks run 2–10, then the headliners
// (Opener, Star, Icon = J, Q, K) and the Flagship (the ace).
// Rank numbers follow poker order (2..14) so straights and comparisons stay simple.

export const LANDS = [
  { id: 'thrill', name: 'Thrill Peak', colour: '#E2473F', rides: 'Coasters, drop towers, launches' },
  { id: 'splash', name: 'Splash Cove', colour: '#2BB3B1', rides: 'Log flumes, rapids, wave pools' },
  { id: 'story', name: 'Storybook Lane', colour: '#F2B33D', rides: 'Carousels, teacups, kiddie trains' },
  { id: 'midnight', name: 'Midnight Row', colour: '#8E4BD1', rides: 'Dark rides, haunted houses, fireworks' },
];

export const LAND_IDS = LANDS.map((l) => l.id);

export const RANKS = [
  { rank: 2, label: '2', guests: 2 },
  { rank: 3, label: '3', guests: 3 },
  { rank: 4, label: '4', guests: 4 },
  { rank: 5, label: '5', guests: 5 },
  { rank: 6, label: '6', guests: 6 },
  { rank: 7, label: '7', guests: 7 },
  { rank: 8, label: '8', guests: 8 },
  { rank: 9, label: '9', guests: 9 },
  { rank: 10, label: '10', guests: 10 },
  { rank: 11, label: 'Opener', short: 'O', guests: 10, headliner: true },
  { rank: 12, label: 'Star', short: 'S', guests: 10, headliner: true },
  { rank: 13, label: 'Icon', short: 'I', guests: 10, headliner: true },
  { rank: 14, label: 'Flagship', short: 'F', guests: 11 },
];

export const RANK_BY_NUMBER = Object.fromEntries(RANKS.map((r) => [r.rank, r]));

// Enhancements (one per card, set by Blueprints).
export const ENHANCEMENTS = {
  neon: { name: 'Neon', thrill: 4 },
  goldTrim: { name: 'Gold Trim', ticketsHeldAtDayEnd: 3 },
  vip: { name: 'VIP', xThrill: 1.5 },
  animatronic: { name: 'Animatronic', everyLand: true },
  concrete: { name: 'Concrete', guests: 50, noRankOrLand: true, alwaysScores: true },
  fastLane: { name: 'Fast Lane', scoresTwice: true, breakChance: 1 / 4 },
};

// Editions (rarer; also on mascots). Season Pass is mascots only.
export const EDITIONS = {
  holo: { name: 'Holo', guests: 50 },
  nightLights: { name: 'Night Lights', thrill: 10 },
  prism: { name: 'Prism', xThrill: 1.5 },
  seasonPass: { name: 'Season Pass', noSlot: true, mascotOnly: true },
};

// Stamps (a corner mark).
export const STAMPS = {
  red: { name: 'Red Stamp', retriggers: 1 },
  gold: { name: 'Gold Stamp', ticketsWhenScored: 3 },
  blue: { name: 'Blue Stamp' }, // makes an Attraction Plan if held on the last Showtime (Milestone 3)
  purple: { name: 'Purple Stamp' }, // makes a Blueprint when closed (Milestone 3)
};

/** A plain ride card. Extra fields (enhancement, edition, stamp) are optional. */
export function makeCard(rank, land, extra = {}) {
  return { id: `${land}-${rank}`, rank, land, ...extra };
}

/** The Classic Park deck: 52 cards, one of each rank in each land. */
export function classicDeck() {
  const cards = [];
  for (const land of LAND_IDS) for (const { rank } of RANKS) cards.push(makeCard(rank, land));
  return cards;
}
