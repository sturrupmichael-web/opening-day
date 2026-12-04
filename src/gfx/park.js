// Code-drawn art for the meta screens: Park Map buildings (lit when you've found what
// they stand for, dark until then) and the skyline pieces that grow behind a run.
// Like the cards, any of these can be replaced from a sprite sheet (see docs/ART.md).

import { Pix, tone, INK } from './pixels.js';

const GOLD = '#F2B33D';
const WHITE = '#FFF6E6';
const DARK = '#2E2552';
const DARK_EDGE = '#3B3166';

/** Paints a lit building's colours, or the same shape in unlit purples. */
const pal = (lit) => (c) => (lit ? c : c === INK ? INK : DARK);

// ---------- Park Map buildings (16 × 16) ----------

function booth(lit) {
  const p = new Pix(16, 16);
  const c = pal(lit);
  // Striped awning.
  for (let x = 2; x < 14; x++) p.rect(x, 3, 1, 4, c(x % 4 < 2 ? '#E2473F' : WHITE));
  for (let x = 2; x < 14; x += 2) p.set(x, 7, c(x % 4 < 2 ? '#E2473F' : WHITE));
  // Counter and posts.
  p.rect(3, 8, 1, 6, c('#8A5A3C'));
  p.rect(12, 8, 1, 6, c('#8A5A3C'));
  p.rect(3, 11, 10, 3, c('#B8862B'));
  if (lit) p.rect(5, 9, 6, 2, GOLD); // warm light inside
  else p.rect(5, 9, 6, 2, DARK_EDGE);
  return p.outline();
}

const KIOSK_ROOF = { blueprint: '#2B7F8E', plan: '#4C8DF6', fireworks: '#D9417A' };

function kiosk(kind, lit) {
  const p = new Pix(16, 16);
  const c = pal(lit);
  const roof = KIOSK_ROOF[kind];
  for (let y = 0; y < 4; y++) p.rect(7 - y * 2, 2 + y, 2 + y * 4, 1, c(y === 0 ? tone(roof, 1.3) : roof));
  p.rect(3, 6, 10, 8, c('#C9B48F'));
  p.rect(6, 8, 4, 3, lit ? GOLD : DARK_EDGE);
  p.rect(7, 11, 2, 3, c('#6B4A34'));
  return p.outline();
}

function tent(lit) {
  const p = new Pix(16, 16);
  const c = pal(lit);
  for (let y = 0; y < 9; y++) {
    const half = Math.round(y * 0.8) + 1;
    for (let x = 8 - half; x < 8 + half; x++) p.set(x, 4 + y, c((x >> 1) % 2 ? '#E2473F' : GOLD));
  }
  p.rect(7, 1, 1, 4, c('#6B4A34'));
  p.rect(8, 1, 3, 2, c('#4CB86B'));
  p.rect(7, 10, 2, 3, lit ? INK : DARK_EDGE);
  return p.outline();
}

function gate(lit) {
  const p = new Pix(16, 16);
  const c = pal(lit);
  p.rect(2, 5, 2, 10, c('#8FA3BF'));
  p.rect(12, 5, 2, 10, c('#8FA3BF'));
  p.rect(1, 2, 14, 4, c('#C2384F'));
  for (let x = 3; x < 13; x += 3) p.set(x, 3, lit ? GOLD : DARK_EDGE);
  for (let x = 4; x < 12; x++) p.set(x, 7 + Math.round(Math.abs(x - 7.5) / 2), c('#8FA3BF'));
  return p.outline();
}

// ---------- skyline pieces ----------

const SILHOUETTE = '#35286A';
const TRIM = '#4A3A86';

/** A ride silhouette for a cleared week, 48 × 40, drawn as one dark shape with a few lights. */
function skylineRide(land) {
  const p = new Pix(48, 40);
  const s = SILHOUETTE;
  const lights = [];
  if (land === 'thrill') {
    // Coaster: a big hill and a loop on stilts.
    for (let x = 0; x < 48; x++) {
      const y = Math.round(10 + 22 * (1 - Math.sin((x / 47) * Math.PI) ** 2) * (x < 24 ? 1 : 0.6));
      p.rect(x, y, 1, 2, s);
      if (x % 6 === 0) p.rect(x, y, 1, 40 - y, s);
      if (x % 8 === 3) lights.push([x, y - 1]);
    }
    p.ring(36, 22, 7, s);
  } else if (land === 'splash') {
    // Flume tower and a chute.
    p.rect(6, 4, 8, 36, s);
    p.rect(4, 2, 12, 3, s);
    p.line(14, 8, 46, 36, s);
    p.line(14, 10, 46, 38, s);
    lights.push([8, 6], [12, 6], [9, 14], [9, 22], [30, 22]);
  } else if (land === 'story') {
    // Carousel: a canopy on a drum.
    for (let y = 0; y < 10; y++) p.rect(24 - y * 2, 10 + y, y * 4 + 1, 1, s);
    p.rect(24, 4, 1, 6, s);
    p.rect(6, 20, 37, 3, s);
    p.rect(8, 23, 33, 17, s);
    for (let x = 8; x < 42; x += 4) lights.push([x, 21]);
  } else {
    // Haunted house: a tall roof and a tower.
    p.rect(8, 18, 24, 22, s);
    for (let y = 0; y < 10; y++) p.rect(20 - y, 8 + y, y * 2 + 1, 1, s);
    p.rect(32, 8, 8, 32, s);
    for (let y = 0; y < 6; y++) p.rect(36 - y, 2 + y, y * 2 + 1, 1, s);
    lights.push([14, 24], [24, 24], [35, 16], [14, 32]);
  }
  // Ride edges catch the light a little.
  for (let y = 1; y < 40; y++) for (let x = 0; x < 48; x++) if (p.get(x, y) === s && !p.get(x, y - 1)) p.set(x, y, TRIM);
  for (const [x, y] of lights) p.set(x, y, GOLD);
  return p;
}

function balloon(colour) {
  const p = new Pix(9, 16);
  p.disc(4, 4, 4, colour);
  p.set(4, 9, colour);
  p.line(4, 10, 3, 15, '#8FA3BF', false);
  return p.outline();
}

export const BALLOON_COLOURS = ['#E2473F', '#2BB3B1', '#F2B33D', '#8E4BD1', '#4CB86B', '#FF4F8B'];

/** Draws park-art sprite `name` ('building:booth', 'skyline:thrill', 'balloon:2'...), or null. */
export function parkArt(name) {
  const [kind, a, b] = name.split(':');
  const lit = b !== 'dark';
  if (kind === 'building') {
    if (a === 'booth') return booth(lit);
    if (a === 'tent') return tent(lit);
    if (a === 'gate') return gate(lit);
    if (a.startsWith('kiosk-')) return kiosk(a.slice(6), lit);
  }
  if (kind === 'skyline') return skylineRide(a);
  if (kind === 'balloon') return balloon(BALLOON_COLOURS[Number(a) % BALLOON_COLOURS.length]);
  return null;
}

/** The sprite names this file can draw (for docs/ART.md and the sheet loader). */
export const PARK_SPRITE_NAMES = [
  ...['booth', 'tent', 'gate', 'kiosk-blueprint', 'kiosk-plan', 'kiosk-fireworks'].flatMap((b) => [`building:${b}`, `building:${b}:dark`]),
  ...['thrill', 'splash', 'story', 'midnight'].map((l) => `skyline:${l}`),
  ...BALLOON_COLOURS.map((_, i) => `balloon:${i}`),
];
