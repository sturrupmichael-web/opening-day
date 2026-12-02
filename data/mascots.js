// Mascots: the rule-benders. You hold up to 5; they fire left to right.
// Milestone 1 ships 12 of the 24 launch mascots, chosen to cover every hook the
// scoring engine needs (flat bonuses, per-card triggers, re-triggers, ×Thrill,
// day-end decay and copying). The rest arrive in Milestone 3.
//
// Hooks (all optional, all pure apart from `self.state` in onDayEnd):
//   onCardScored(ctx, card, self) -> effect | null   each time a played card scores
//   onHandScored(ctx, self)       -> effect | null   once, after cards and held effects
//   retriggers(ctx, card, i, self) -> number         extra times scored card i scores
//   onDayEnd(day, self)           -> { tickets?, remove? } and may update self.state
//   initState()                   -> the mascot's starting state
// An effect is { guests?, thrill?, xThrill? }.
// ctx (built by the engine): { combo, contains, played, scoring, held, state }.

const landBoost = (id, name, land, landName) => ({
  id,
  name,
  rarity: 'common',
  text: `${landName} cards give +3 Thrill when scored`,
  onCardScored: (ctx, card) => (card.land === land || card.enhancement === 'animatronic' ? { thrill: 3 } : null),
});

export const MASCOTS = [
  { id: 'ticketTaker', name: 'Ticket Taker', rarity: 'common', text: '+4 Thrill', onHandScored: () => ({ thrill: 4 }) },
  {
    id: 'churroCart',
    name: 'Churro Cart',
    rarity: 'common',
    text: "+60 Guests; −10 each day it's held",
    initState: () => ({ guests: 60 }),
    onHandScored: (ctx, self) => ({ guests: self.state.guests }),
    onDayEnd: (day, self) => {
      self.state.guests -= 10;
      return self.state.guests <= 0 ? { remove: true } : {};
    },
  },
  landBoost('splashZone', 'Splash Zone', 'splash', 'Splash Cove'),
  landBoost('coasterNerd', 'Coaster Nerd', 'thrill', 'Thrill Peak'),
  landBoost('storyteller', 'Storyteller', 'story', 'Storybook Lane'),
  landBoost('nightOwl', 'Night Owl', 'midnight', 'Midnight Row'),
  {
    id: 'queueManager',
    name: 'Queue Manager',
    rarity: 'common',
    text: '+12 Thrill if the hand is a Parade Route',
    onHandScored: (ctx) => (ctx.contains.straight ? { thrill: 12 } : null),
  },
  {
    id: 'twinSpinners',
    name: 'Twin Spinners',
    rarity: 'common',
    text: '+8 Thrill if the hand contains a pair',
    onHandScored: (ctx) => (ctx.contains.pair ? { thrill: 8 } : null),
  },
  {
    id: 'ridePhotographer',
    name: 'Ride Photographer',
    rarity: 'uncommon',
    text: 'Re-triggers the first card scored',
    retriggers: (ctx, card, i) => (i === 0 ? 1 : 0),
  },
  {
    id: 'characterGreeter',
    name: 'Character Greeter',
    rarity: 'uncommon',
    text: 'Headliners (Opener, Star, Icon) give +30 Guests when scored',
    onCardScored: (ctx, card) => (card.rank >= 11 && card.rank <= 13 && card.enhancement !== 'concrete' ? { guests: 30 } : null),
  },
  {
    id: 'fireworksTech',
    name: 'Fireworks Tech',
    rarity: 'rare',
    text: '×3 Thrill on the last Showtime of the day',
    onHandScored: (ctx) => (ctx.state.showtimesLeft === 1 ? { xThrill: 3 } : null),
  },
  {
    id: 'parkPlanner',
    name: 'Park Planner',
    rarity: 'rare',
    text: 'Copies the mascot to its right',
    copiesRight: true,
  },
];

export const MASCOT_BY_ID = Object.fromEntries(MASCOTS.map((m) => [m.id, m]));

// Shop odds and prices by rarity (Legendary only comes from Fireworks).
export const RARITIES = {
  common: { odds: 0.7, price: [3, 5] },
  uncommon: { odds: 0.25, price: [6, 8] },
  rare: { odds: 0.05, price: [8, 10] },
  legendary: { odds: 0, price: [20, 20] },
};

/** A held mascot instance. */
export function makeMascot(id, extra = {}) {
  const def = MASCOT_BY_ID[id];
  if (!def) throw new Error(`Unknown mascot: ${id}`);
  return { id, state: def.initState ? def.initState() : {}, ...extra };
}
