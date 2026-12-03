// Boss Events: park events with a rule for one day. One is picked at random per week
// (from those allowed that week) and shown when the week starts. Week 8 always picks
// one of the three finals, which pay 8.
//
// Rule fields the engine reads:
//   debuffLand        cards of this land don't score
//   weather           a Rain Poncho cancels the debuff
//   faceDownFirst     the first queue is dealt face down
//   oneCombo          only the first combo played today can score
//   stuckEachShowtime one random queue card can't be played or closed, re-picked each draw
//   showtimes         added to the day's Showtimes
//   exactlyFive       every Showtime must be exactly 5 cards
//   closureCost       Tickets per Closure
//   headlinersFaceDown headliners are drawn face down
//   targetScale       multiplies the day's target
//   disableLeftMascot the leftmost mascot does nothing
//   repeatHalf        a combo already played today scores half
//   randomLandEachShowtime one land (re-picked each Showtime) doesn't score

export const BOSSES = [
  { id: 'thunderstorm', name: 'Thunderstorm', text: "Splash Cove cards don't score", minWeek: 1, debuffLand: 'splash', weather: true },
  { id: 'powerOutage', name: 'Power Outage', text: "Midnight Row cards don't score", minWeek: 1, debuffLand: 'midnight' },
  { id: 'heatWave', name: 'Heat Wave', text: "Thrill Peak cards don't score", minWeek: 1, debuffLand: 'thrill', weather: true },
  { id: 'napTime', name: 'Nap Time', text: "Storybook Lane cards don't score", minWeek: 1, debuffLand: 'story' },
  { id: 'safetyInspection', name: 'Safety Inspection', text: 'The first Showtime is played face down', minWeek: 2, faceDownFirst: true },
  { id: 'tourBus', name: 'Tour Bus', text: 'Only one combo type can score today', minWeek: 2, oneCombo: true },
  { id: 'rideBreakdown', name: 'Ride Breakdown', text: 'One random card in your queue is stuck each Showtime', minWeek: 2, stuckEachShowtime: true },
  { id: 'construction', name: 'Construction', text: '−1 Showtime', minWeek: 2, showtimes: -1 },
  { id: 'vipVisit', name: 'VIP Visit', text: 'Every Showtime must be exactly 5 cards', minWeek: 3, exactlyFive: true },
  { id: 'budgetCut', name: 'Budget Cut', text: 'Each Closure costs 1 Ticket', minWeek: 3, closureCost: 1 },
  { id: 'fogBank', name: 'Fog Bank', text: 'Headliners are drawn face down', minWeek: 4, headlinersFaceDown: true, weather: true },
  { id: 'holidayCrush', name: 'Holiday Crush', text: 'Target ×3, but +1 Showtime', minWeek: 5, targetScale: 3, showtimes: 1 },
];

export const FINAL_BOSSES = [
  { id: 'grandGala', name: 'Grand Gala', text: 'The leftmost mascot is disabled', final: true, disableLeftMascot: true },
  { id: 'criticsVisit', name: "Critic's Visit", text: 'Hands that reuse an earlier combo score half', final: true, repeatHalf: true },
  { id: 'hurricaneSeason', name: 'Hurricane Season', text: 'Each Showtime, one land stops scoring at random', final: true, randomLandEachShowtime: true, weather: true },
];

export const BOSS_BY_ID = Object.fromEntries([...BOSSES, ...FINAL_BOSSES].map((b) => [b.id, b]));

/** Bosses that can appear in a week (1–8). */
export function bossPool(week) {
  return week >= 8 ? FINAL_BOSSES : BOSSES.filter((b) => b.minWeek <= week);
}
