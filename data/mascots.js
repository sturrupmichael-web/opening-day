// Mascots: the rule-benders. You hold up to 5; they fire left to right.
// All 24 launch mascots. Price is drawn from the rarity's range (RARITIES below).
//
// Hooks (all optional, all pure apart from `self.state` in onDayEnd / onWeekEnd):
//   onCardScored(ctx, card, self) -> effect | null   each time a played card scores
//   onHandScored(ctx, self)       -> effect | null   once, after cards and held effects
//   retriggers(ctx, card, i, self) -> number         extra times scored card i scores
//   onDayEnd(end, self)           -> { tickets?, remove? } and may update self.state
//                                    end: { day, won, tickets } (tickets held now)
//   onWeekEnd(self)               -> may update self.state
//   initState()                   -> the mascot's starting state
// Passive flags read elsewhere: extraShowtimes, weatherProof, noBreakdowns,
// lostAndFound, sellBonus (state.sellBonus), copiesRight.
// An effect is { guests?, thrill?, xThrill? }.
// ctx (built by the engine): { combo, contains, played, scoring, held, state }.
// ctx.state.stats holds run totals, e.g. stats.combos.paradeRoute.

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
    id: 'parkingLot',
    name: 'Parking Lot',
    rarity: 'common',
    text: '+1 Ticket for every 10 you hold at the end of the day (max +5)',
    onDayEnd: (end) => ({ tickets: Math.min(5, Math.floor(end.tickets / 10)) }),
  },
  {
    id: 'rainPoncho',
    name: 'Rain Poncho',
    rarity: 'common',
    text: "Weather bosses can't debuff your cards",
    weatherProof: true,
  },
  {
    id: 'ridePhotographer',
    name: 'Ride Photographer',
    rarity: 'uncommon',
    text: 'Re-triggers the first card scored',
    retriggers: (ctx, card, i) => (i === 0 ? 1 : 0),
  },
  {
    id: 'seasonPassHolder',
    name: 'Season Pass Holder',
    rarity: 'uncommon',
    text: 'Gains +1 Thrill each day you win without using a Closure',
    initState: () => ({ thrill: 0 }),
    onHandScored: (ctx, self) => (self.state.thrill ? { thrill: self.state.thrill } : null),
    onDayEnd: (end, self) => {
      if (end.won && end.day.closuresUsed === 0) self.state.thrill += 1;
      return {};
    },
  },
  {
    id: 'giftShop',
    name: 'Gift Shop',
    rarity: 'uncommon',
    text: 'Sell value goes up 2 Tickets each week',
    initState: () => ({ sellBonus: 0 }),
    onWeekEnd: (self) => {
      self.state.sellBonus += 2;
    },
  },
  {
    id: 'liftHill',
    name: 'Lift Hill',
    rarity: 'uncommon',
    text: '+2 Thrill for each card in the Parade Route',
    onHandScored: (ctx) => (ctx.contains.straight ? { thrill: 2 * ctx.scoring.filter((c) => c.enhancement !== 'concrete').length } : null),
  },
  {
    id: 'lostAndFound',
    name: 'Lost & Found',
    rarity: 'uncommon',
    text: 'Closed cards have a 1 in 4 chance to come back as Gold Trim',
    lostAndFound: 1 / 4,
  },
  {
    id: 'characterGreeter',
    name: 'Character Greeter',
    rarity: 'uncommon',
    text: 'Headliners (Opener, Star, Icon) give +30 Guests when scored',
    onCardScored: (ctx, card) => (card.rank >= 11 && card.rank <= 13 && card.enhancement !== 'concrete' ? { guests: 30 } : null),
  },
  {
    id: 'fastPass',
    name: 'Fast Pass',
    rarity: 'uncommon',
    text: '+1 Showtime each day',
    extraShowtimes: 1,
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
  {
    id: 'hauntedHost',
    name: 'Haunted Host',
    rarity: 'rare',
    text: 'Midnight Row headliners give ×1.5 Thrill',
    onCardScored: (ctx, card) =>
      card.rank >= 11 && card.rank <= 13 && card.enhancement !== 'concrete' && (card.land === 'midnight' || card.enhancement === 'animatronic') ? { xThrill: 1.5 } : null,
  },
  {
    id: 'nightParade',
    name: 'Night Parade',
    rarity: 'rare',
    text: '×1 Thrill, plus ×0.25 for each Parade Route played this run',
    onHandScored: (ctx) => {
      const n = (ctx.state.stats?.combos?.paradeRoute ?? 0) + (ctx.combo === 'paradeRoute' ? 1 : 0);
      return { xThrill: 1 + 0.25 * n };
    },
  },
  {
    id: 'mechanic',
    name: 'Mechanic',
    rarity: 'rare',
    text: 'Fast Lane cards never break down',
    noBreakdowns: true,
  },
  {
    id: 'theFounder',
    name: 'The Founder',
    rarity: 'legendary',
    text: '×2 Thrill for each land in the played hand',
    onHandScored: (ctx) => {
      const lands = new Set();
      for (const c of ctx.played) {
        if (c.enhancement === 'concrete') continue;
        if (c.enhancement === 'animatronic') return { xThrill: 8 };
        lands.add(c.land);
      }
      return lands.size ? { xThrill: 2 * lands.size } : null;
    },
  },
  {
    id: 'grandMarshal',
    name: 'Grand Marshal',
    rarity: 'legendary',
    text: 'Every scored card re-triggers once',
    retriggers: () => 1,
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

/** True if any held mascot (or a Park Planner copying one) has this passive flag. */
export function hasPassive(mascots, flag) {
  return mascots.some((m, i) => {
    let def = MASCOT_BY_ID[m.id];
    for (let j = i; def.copiesRight && j + 1 < mascots.length; j++) def = MASCOT_BY_ID[mascots[j + 1].id];
    return !def.copiesRight && def[flag];
  });
}

/** Sum of a numeric passive flag across held mascots (Park Planner copies count). */
export function sumPassive(mascots, flag) {
  return mascots.reduce((n, m, i) => {
    let def = MASCOT_BY_ID[m.id];
    for (let j = i; def.copiesRight && j + 1 < mascots.length; j++) def = MASCOT_BY_ID[mascots[j + 1].id];
    return n + (def.copiesRight ? 0 : def[flag] ?? 0);
  }, 0);
}

/** A held mascot instance. */
export function makeMascot(id, extra = {}) {
  const def = MASCOT_BY_ID[id];
  if (!def) throw new Error(`Unknown mascot: ${id}`);
  return { id, state: def.initState ? def.initState() : {}, ...extra };
}
