// The Gift Shop: shelf weights, Souvenir Packs, Park Upgrades (vouchers), Promo Tags
// and the economy numbers. All tunable here.

export const ECONOMY = {
  interestPer: 5, // 1 Ticket of interest per 5 held
  interestCap: 5,
  perUnusedShowtime: 1,
  rerollBase: 5,
  rerollStep: 1,
  shelfSlots: 2,
  packSlots: 2,
  consumableSlots: 2,
};

// What a shelf slot holds (relative weights).
export const SHELF_WEIGHTS = { mascot: 20, blueprint: 4, plan: 4 };

export const PACKS = [
  { id: 'ridePack', name: 'Ride Pack', kind: 'ride', text: 'Pick 1 of 3 ride cards for your deck', choices: 3, price: 4, weight: 4 },
  { id: 'blueprintPack', name: 'Blueprint Pack', kind: 'blueprint', text: 'Pick 1 of 3 Blueprints', choices: 3, price: 4, weight: 4 },
  { id: 'planPack', name: 'Plan Pack', kind: 'plan', text: 'Pick 1 of 3 Attraction Plans (used at once)', choices: 3, price: 4, weight: 4 },
  { id: 'mascotPack', name: 'Mascot Pack', kind: 'mascot', text: 'Pick 1 of 2 mascots', choices: 2, price: 6, weight: 1.5 },
  { id: 'fireworksPack', name: 'Fireworks Pack', kind: 'fireworks', text: 'Pick 1 of 2 Fireworks', choices: 2, price: 8, weight: 0.5 },
];
export const PACK_BY_ID = Object.fromEntries(PACKS.map((p) => [p.id, p]));

// Chance a ride from a Ride Pack comes with extras.
export const RIDE_PACK_EXTRAS = { enhancement: 0.4, edition: 0.08, stamp: 0.1 };

// Park Upgrades: one on offer each week, permanent for the run.
export const VOUCHERS = [
  { id: 'extraQueue', name: 'Extra Queue', text: '+1 queue size', price: 10, queue: 1 },
  { id: 'biggerLot', name: 'Bigger Lot', text: 'Interest cap 10', price: 10, interestCap: 10 },
  { id: 'nightHours', name: 'Night Hours', text: '+1 Showtime each day', price: 10, showtimes: 1 },
  { id: 'overstock', name: 'Overstock', text: '+1 shelf slot', price: 10, shelf: 1 },
  { id: 'maintenanceCrew', name: 'Maintenance Crew', text: '+1 Closure each day', price: 10, closures: 1 },
  { id: 'characterWing', name: 'Character Wing', text: '+1 mascot slot', price: 10, mascotSlots: 1 },
  { id: 'seasonSale', name: 'Season Sale', text: 'Everything in the Gift Shop costs 25% less', price: 10, discount: 0.25 },
  { id: 'luckyCoin', name: 'Lucky Coin', text: 'Rerolls cost 2 less', price: 10, rerollDiscount: 2 },
];
export const VOUCHER_BY_ID = Object.fromEntries(VOUCHERS.map((v) => [v.id, v]));

// Promo Tags: the reward for skipping a Weekday or Weekend.
export const TAGS = [
  { id: 'freePack', name: 'Free Pack', text: 'Open a free Souvenir Pack now' },
  { id: 'freeMascot', name: 'Free Mascot', text: 'Hire a free Uncommon mascot (or +5 Tickets if no slot)' },
  { id: 'doubleTickets', name: 'Double Tickets', text: "Double the next day's pay" },
];
export const TAG_BY_ID = Object.fromEntries(TAGS.map((t) => [t.id, t]));
