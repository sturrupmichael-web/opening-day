// Where everything sits on the 270 × 480 internal canvas (portrait).
// Placeholder boxes for now; the pixel art in Milestone 4 reuses these spots.

export const W = 270;
export const H = 480;

export const CARD_W = 46;
export const CARD_H = 64;
export const TILE = 36;

export const HEADER_Y = 6;
// The settings gear, top right (a bigger tap target than the icon).
export const GEAR = { x: 250, y: 2, w: 18, h: 16 };
export const SETTINGS = { x: 16, y: 90, w: 238, h: 230 };
export const SETTINGS_DONE = { x: 16, y: 334, w: 238, h: 40 };
export const SETTINGS_MAP = { x: 16, y: 384, w: 116, h: 32 };
export const SETTINGS_ABANDON = { x: 138, y: 384, w: 116, h: 32 };
// End screen: the park skyline and Share.
export const END_SKYLINE_Y = 330;
export const SHARE_BUTTON = { x: 16, y: 350, w: 238, h: 40 };
// Park Map.
export const MAP_INFO = { x: 12, y: 346, w: 246, h: 48 };
export const MAP_BACK = { x: 16, y: 420, w: 238, h: 40 };
// New run: park and Crowd Level.
export const PICKER_PARK = { x: 12, y: 76, w: 246, h: 130 };
export const PICKER_CROWD = { x: 12, y: 216, w: 246, h: 150 };
export const PICKER_BACK = { x: 12, y: 404, w: 80, h: 40 };
export const PICKER_START = { x: 98, y: 404, w: 160, h: 40 };
export const BAR = { x: 12, y: 19, w: 246, h: 12 };
export const MASCOT_Y = 36;
export const CONSUMABLES = { y: 77, h: 16, w: 118, xs: [12, 140] };
export const COMBO_Y = 98;
export const COUNTER = { y: 108, h: 30, guestsX: 16, thrillX: 146, w: 108 };
export const BOSS_Y = 144;
export const PLAYED_Y = 166;
export const TOTAL_Y = 238;
export const QUEUE_Y = 300;
export const QUEUE_LIFT = 14;
export const INFO_Y = 378;
export const BUTTONS = {
  close: { x: 12, y: 404, w: 120, h: 40 },
  play: { x: 138, y: 404, w: 120, h: 40 },
};
// One wide button at the bottom (Collect, Next day, New run).
export const WIDE_BUTTON = { x: 16, y: 404, w: 238, h: 40 };
// The info panel (details of a tapped mascot, consumable or shop item).
export const PANEL = { x: 12, y: 154, w: 246, h: 112 };
export const PANEL_BUTTONS = [
  { x: 24, y: 228, w: 104, h: 28 },
  { x: 142, y: 228, w: 104, h: 28 },
];

// Week preview: three day boxes.
export const DAY_BOX = (i) => ({ x: 12, y: 104 + i * 86, w: 246, h: 80 });
export const DAY_BUTTONS = (i) => ({
  play: { x: 150, y: 104 + i * 86 + 44, w: 98, h: 28 },
  skip: { x: 22, y: 104 + i * 86 + 44, w: 98, h: 28 },
});

// Gift Shop.
export const SHELF_Y = 120;
export const SHELF_ITEM = { w: 58, h: 70 };
export const SHOP_LOWER_Y = 290;
export const SHOP_BUTTONS = {
  reroll: { x: 12, y: 404, w: 120, h: 40 },
  leave: { x: 138, y: 404, w: 120, h: 40 },
};

// Pack choices.
export const CHOICE_Y = 300;

/** Left edge of mascot slot i of n slots, centred. */
export function mascotX(i, n = 5) {
  const gap = n > 5 ? 2 : 6;
  const total = n * TILE + (n - 1) * gap;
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

/** Left edge of item i of n in a centred row of items w wide. */
export function rowX(i, n, w, gap = 6) {
  const total = n * w + (n - 1) * gap;
  return Math.round((W - total) / 2) + i * (w + gap);
}

/** Left edge of played card i out of n, centred in the play area. */
export const playedX = (i, n) => rowX(i, n, CARD_W, 4);

export const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
