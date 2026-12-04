// Crowd Levels: difficulty stakes 1–8. Each level keeps every rule of the ones below it.
// You unlock the next level by winning on the one before (profile.js).

export const CROWD_LEVELS = [
  { level: 1, name: 'Opening Day', text: 'The park as designed' },
  { level: 2, name: 'Busy Season', text: 'Targets grow 5% faster each week', targetGrowth: 0.05 },
  { level: 3, name: 'Rough Weather', text: 'Any Boss Event can turn up, from week 1', anyBoss: true },
  { level: 4, name: 'Upkeep', text: 'Each mascot costs 1 Ticket at every payout', upkeep: 1 },
  { level: 5, name: 'Short Staffed', text: '−1 Closure', closures: -1 },
  { level: 6, name: 'Rentals', text: '1 in 3 shop mascots are Rented: they leave after 5 days', rentals: 1 / 3 },
  { level: 7, name: 'Packed House', text: 'Targets grow another 5% faster each week', targetGrowth: 0.05 },
  { level: 8, name: 'Grand Opening', text: '−1 Showtime on Boss Events', bossShowtimes: -1 },
];

export const MAX_CROWD = CROWD_LEVELS.length;
export const RENTAL_DAYS = 5;

/** The combined rules for Crowd Level `n` (everything at or below it). */
export function crowdRules(n) {
  const r = { targetGrowth: 0, anyBoss: false, upkeep: 0, closures: 0, rentals: 0, bossShowtimes: 0 };
  for (const c of CROWD_LEVELS.slice(0, Math.max(1, Math.min(MAX_CROWD, n)))) {
    r.targetGrowth += c.targetGrowth ?? 0;
    r.anyBoss ||= !!c.anyBoss;
    r.upkeep += c.upkeep ?? 0;
    r.closures += c.closures ?? 0;
    r.rentals = Math.max(r.rentals, c.rentals ?? 0);
    r.bossShowtimes += c.bossShowtimes ?? 0;
  }
  return r;
}
