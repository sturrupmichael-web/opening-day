// Consumables: you hold up to 2. Three kinds:
//   Blueprints (change cards in your queue; most need you to pick cards first)
//   Attraction Plans (level up one combo)
//   Fireworks (big swings with a cost; only from Fireworks Packs)
//
// `cards: [min, max]` says how many queue cards must be selected to use it (omitted:
// none). `apply(env)` changes a cloned run in place. env:
//   { run, day, cards, rng, newCard(card), destroy(card), addMascot(id), addConsumable(id) }
// `cards` are the selected card objects inside env.day.queue. Return a string to refuse.

import { LANDS, ENHANCEMENTS } from './rides.js';
import { COMBOS } from './combos.js';

const enhance = (id, enhancement, name, max, text) => ({
  id,
  kind: 'blueprint',
  name,
  text,
  cards: [1, max],
  apply: ({ cards }) => {
    for (const c of cards) c.enhancement = enhancement;
  },
});

export const BLUEPRINTS = [
  enhance('renovate', 'neon', 'Renovate', 2, `Add Neon to up to 2 cards (+${ENHANCEMENTS.neon.thrill} Thrill when scored)`),
  enhance('goldLeaf', 'goldTrim', 'Gold Leaf', 2, 'Add Gold Trim to up to 2 cards (+3 Tickets if held at day end)'),
  enhance('vipLounge', 'vip', 'VIP Lounge', 1, 'Make 1 card VIP (×1.5 Thrill when scored)'),
  enhance('animatronics', 'animatronic', 'Animatronics', 2, 'Make up to 2 cards Animatronic (count as every land)'),
  enhance('pourConcrete', 'concrete', 'Pour Concrete', 1, 'Make 1 card Concrete (+50 Guests, always scores)'),
  enhance('expressLine', 'fastLane', 'Express Line', 1, 'Make 1 card Fast Lane (scores twice, may break down)'),
  ...LANDS.map((land) => ({
    id: `retheme-${land.id}`,
    kind: 'blueprint',
    name: `Re-theme: ${land.name}`,
    text: `Change up to 3 cards to ${land.name}`,
    cards: [1, 3],
    apply: ({ cards }) => {
      for (const c of cards) c.land = land.id;
    },
  })),
  {
    id: 'expansion',
    kind: 'blueprint',
    name: 'Expansion',
    text: 'Copy 1 card into your deck',
    cards: [1, 1],
    apply: ({ cards, newCard }) => newCard(structuredClone(cards[0])),
  },
  {
    id: 'demolish',
    kind: 'blueprint',
    name: 'Demolish',
    text: 'Destroy up to 2 cards',
    cards: [1, 2],
    apply: ({ cards, destroy }) => cards.forEach(destroy),
  },
  {
    id: 'ribbonCutting',
    kind: 'blueprint',
    name: 'Ribbon Cutting',
    text: '+1 rank on up to 2 cards (a Flagship becomes a 2)',
    cards: [1, 2],
    apply: ({ cards }) => {
      for (const c of cards) c.rank = c.rank === 14 ? 2 : c.rank + 1;
    },
  },
  {
    id: 'ticketBooth',
    kind: 'blueprint',
    name: 'Ticket Booth',
    text: 'Double your Tickets (max +20)',
    apply: ({ run }) => {
      run.tickets += Math.min(20, Math.max(0, run.tickets));
    },
  },
  {
    id: 'talentScout',
    kind: 'blueprint',
    name: 'Talent Scout',
    text: 'Hire a random Common mascot (needs a free slot)',
    apply: ({ addMascot }) => addMascot('common'),
  },
];

const PLAN_NAMES = {
  singleRide: 'Ticket Stub Plan',
  twinRides: 'Twin Track Plan',
  doubleFeature: 'Double Bill Plan',
  rideCluster: 'Hub Plan',
  paradeRoute: 'Loop-the-Loop Plan',
  themedLand: 'Land Charter Plan',
  soldOut: 'Grand Opening Plan',
  rideQuad: 'Quad Lift Plan',
  grandTour: 'Monorail Plan',
  megaRide: 'Mega-Ride Plan',
  landTakeover: 'Takeover Plan',
  openingCeremony: 'Ceremony Plan',
};

export const PLANS = COMBOS.map((c) => ({
  id: `plan-${c.id}`,
  kind: 'plan',
  combo: c.id,
  secret: !!c.secret,
  name: PLAN_NAMES[c.id],
  text: `Level up ${c.name} (+${c.levelGuests} Guests, +${c.levelThrill} Thrill)`,
  apply: ({ run }) => {
    run.comboLevels[c.id] = (run.comboLevels[c.id] ?? 1) + 1;
  },
}));

const stamp = (id, name, colour, text) => ({
  id,
  kind: 'fireworks',
  name,
  text,
  cards: [1, 1],
  apply: ({ cards }) => {
    cards[0].stamp = colour;
  },
});

export const FIREWORKS = [
  {
    id: 'grandFinale',
    kind: 'fireworks',
    name: 'Grand Finale',
    text: 'Hire a Legendary mascot, but every other mascot leaves',
    apply: ({ run, addMascot }) => {
      run.mascots = [];
      addMascot('legendary');
    },
  },
  {
    id: 'blackout',
    kind: 'fireworks',
    name: 'Blackout',
    text: 'Add Prism to a random mascot, but −1 queue size',
    apply: ({ run, rng, pick }) => {
      const plain = run.mascots.filter((m) => !m.edition);
      if (!plain.length) return 'No mascot without an edition';
      pick(rng, plain).edition = 'prism';
      run.queueBonus -= 1;
    },
  },
  {
    id: 'gateCrash',
    kind: 'fireworks',
    name: 'Gate Crash',
    text: 'Add a Red Stamp (re-trigger) to 1 card, but lose all Tickets',
    cards: [1, 1],
    apply: ({ run, cards }) => {
      cards[0].stamp = 'red';
      run.tickets = 0;
    },
  },
  stamp('goldenHour', 'Golden Hour', 'gold', 'Add a Gold Stamp to 1 card (3 Tickets when it scores)'),
  stamp('blueMoon', 'Blue Moon', 'blue', 'Add a Blue Stamp to 1 card (makes a Plan if held at day end)'),
  stamp('twilight', 'Twilight', 'purple', 'Add a Purple Stamp to 1 card (makes a Blueprint when closed)'),
  {
    id: 'hologramShow',
    kind: 'fireworks',
    name: 'Hologram Show',
    text: 'Add Holo to a random mascot, but lose half your Tickets',
    apply: ({ run, rng, pick }) => {
      const plain = run.mascots.filter((m) => !m.edition);
      if (!plain.length) return 'No mascot without an edition';
      pick(rng, plain).edition = 'holo';
      run.tickets = Math.floor(run.tickets / 2);
    },
  },
  {
    id: 'seasonTicket',
    kind: 'fireworks',
    name: 'Season Ticket',
    text: "Give a random mascot Season Pass (doesn't use a slot), but −1 Closure each day",
    apply: ({ run, rng, pick }) => {
      const plain = run.mascots.filter((m) => !m.edition);
      if (!plain.length) return 'No mascot without an edition';
      pick(rng, plain).edition = 'seasonPass';
      run.closureBonus -= 1;
    },
  },
];

export const CONSUMABLES = [...BLUEPRINTS, ...PLANS, ...FIREWORKS];
export const CONSUMABLE_BY_ID = Object.fromEntries(CONSUMABLES.map((c) => [c.id, c]));
export const PRICES = { blueprint: 3, plan: 3, fireworks: 4 };
