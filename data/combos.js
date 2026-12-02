// Park combos: poker hands with park names. Values are balancing starting points
// from the design doc. Each Attraction Plan raises a combo one level, adding
// levelGuests / levelThrill. Listed strongest first (the order combos are checked in).

export const COMBOS = [
  { id: 'openingCeremony', name: 'Opening Ceremony', poker: 'Flush five', guests: 160, thrill: 16, levelGuests: 50, levelThrill: 3, secret: true },
  { id: 'landTakeover', name: 'Land Takeover', poker: 'Flush house', guests: 140, thrill: 14, levelGuests: 40, levelThrill: 4, secret: true },
  { id: 'megaRide', name: 'Mega-Ride', poker: 'Five of a kind', guests: 120, thrill: 12, levelGuests: 35, levelThrill: 3, secret: true },
  { id: 'grandTour', name: 'Grand Tour', poker: 'Straight flush', guests: 100, thrill: 8, levelGuests: 40, levelThrill: 4 },
  { id: 'rideQuad', name: 'Ride Quad', poker: 'Four of a kind', guests: 60, thrill: 7, levelGuests: 30, levelThrill: 3 },
  { id: 'soldOut', name: 'Sold Out', poker: 'Full house', guests: 40, thrill: 4, levelGuests: 25, levelThrill: 2 },
  { id: 'themedLand', name: 'Themed Land', poker: 'Flush', guests: 35, thrill: 4, levelGuests: 15, levelThrill: 2 },
  { id: 'paradeRoute', name: 'Parade Route', poker: 'Straight', guests: 30, thrill: 4, levelGuests: 30, levelThrill: 3 },
  { id: 'rideCluster', name: 'Ride Cluster', poker: 'Three of a kind', guests: 30, thrill: 3, levelGuests: 20, levelThrill: 2 },
  { id: 'doubleFeature', name: 'Double Feature', poker: 'Two pair', guests: 20, thrill: 2, levelGuests: 20, levelThrill: 1 },
  { id: 'twinRides', name: 'Twin Rides', poker: 'Pair', guests: 10, thrill: 2, levelGuests: 15, levelThrill: 1 },
  { id: 'singleRide', name: 'Single Ride', poker: 'High card', guests: 5, thrill: 1, levelGuests: 10, levelThrill: 1 },
];

export const COMBO_BY_ID = Object.fromEntries(COMBOS.map((c) => [c.id, c]));

/** Base Guests and Thrill for a combo at a level (level 1 = base). */
export function comboBase(id, level = 1) {
  const c = COMBO_BY_ID[id];
  return { guests: c.guests + c.levelGuests * (level - 1), thrill: c.thrill + c.levelThrill * (level - 1) };
}
