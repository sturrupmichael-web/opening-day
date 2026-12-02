// The attendance target curve and pay, kept as data so it can be tuned without
// code changes. Weekend = 1.5× Weekday, Boss Event = 2×.

export const WEEKS = [
  { week: 1, weekday: 300, pay: [3, 4, 5] },
  { week: 2, weekday: 800, pay: [3, 4, 5] },
  { week: 3, weekday: 2000, pay: [3, 4, 5] },
  { week: 4, weekday: 5000, pay: [3, 4, 5] },
  { week: 5, weekday: 11000, pay: [3, 4, 5] },
  { week: 6, weekday: 20000, pay: [3, 4, 5] },
  { week: 7, weekday: 35000, pay: [3, 4, 5] },
  { week: 8, weekday: 50000, pay: [3, 4, 8] },
];

export const DAY_KINDS = [
  { id: 'weekday', name: 'Weekday', targetScale: 1 },
  { id: 'weekend', name: 'Weekend', targetScale: 1.5 },
  { id: 'boss', name: 'Boss Event', targetScale: 2 },
];

export const DEFAULTS = {
  showtimes: 4,
  closures: 3,
  startingTickets: 4,
  queueSize: 8,
  mascotSlots: 5,
  maxPlay: 5,
  maxClose: 5,
};

/** Attendance target for a week (1–8) and day index (0 weekday, 1 weekend, 2 boss). */
export function dayTarget(week, dayIndex) {
  return Math.round(WEEKS[week - 1].weekday * DAY_KINDS[dayIndex].targetScale);
}
