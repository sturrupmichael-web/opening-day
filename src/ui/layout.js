// Where everything sits on the 270 × 480 internal canvas (portrait).
// Milestone 2 draws placeholder boxes; the pixel art in Milestone 4 reuses these spots.

export const W = 270;
export const H = 480;

export const CARD_W = 46;
export const CARD_H = 64;
export const TILE = 36;

export const HEADER_Y = 6;
export const BAR = { x: 12, y: 22, w: 246, h: 12 };
export const MASCOT_Y = 42;
export const COMBO_Y = 92;
export const COUNTER = { y: 100, h: 34, guestsX: 16, thrillX: 146, w: 108 };
export const PLAYED_Y = 162;
export const TOTAL_Y = 244;
export const QUEUE_Y = 300;
export const QUEUE_LIFT = 14;
export const INFO_Y = 378;
export const BUTTONS = {
  close: { x: 16, y: 404, w: 112, h: 40 },
  play: { x: 142, y: 404, w: 112, h: 40 },
};
export const OVERLAY_BUTTON = { x: 75, y: 300, w: 120, h: 36 };

/** Left edge of mascot slot i (5 slots, centred). */
export function mascotX(i) {
  const gap = 6;
  const total = 5 * TILE + 4 * gap;
  return Math.round((W - total) / 2) + i * (TILE + gap);
}

/** Left edge of queue slot i out of n, fanned to fit the width. */
export function queueX(i, n) {
  const margin = 10;
  if (n <= 1) return Math.round((W - CARD_W) / 2);
  const step = Math.min(CARD_W + 4, (W - 2 * margin - CARD_W) / (n - 1));
  const total = step * (n - 1) + CARD_W;
  return Math.round((W - total) / 2 + i * step);
}

/** Left edge of played card i out of n, centred in the play area. */
export function playedX(i, n) {
  const gap = 4;
  const total = n * CARD_W + (n - 1) * gap;
  return Math.round((W - total) / 2) + i * (CARD_W + gap);
}

export const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
