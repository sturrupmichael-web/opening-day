// First-draft pixel art, drawn in code: ride art for every card, card frames and backs,
// 24 mascot portraits and consumable / shop icons. Rides use 3–4 tone shading and
// 1 px ink outlines over their own dithered dusk sky.
//
// Every sprite has a name (see SPRITE_NAMES in atlas.js). sprite(name) returns a canvas:
// the hand-drawn one from a loaded sprite sheet if there is one, otherwise the one drawn
// here. So art from Aseprite replaces these one sprite at a time, with no code change.

import { Pix, tone, mix, INK, makeCanvas } from './pixels.js';
import { override, atlasVersion } from './atlas.js';
import { parkArt } from './park.js';
import { drawText } from './font.js';
import { LANDS, RANK_BY_NUMBER } from '../../data/rides.js';

const LAND = Object.fromEntries(LANDS.map((l) => [l.id, l.colour]));
const SKY_TOP = '#1B1540';
const SKY_LOW = '#3A2463';
const CREAM = '#F4E9D2';
const GOLD = '#F2B33D';
const WHITE = '#FFF6E6';

const cache = new Map();

/** The sprite called `name` (a canvas), from the sprite sheet if loaded, else drawn here. */
export function sprite(name) {
  const o = override(name);
  if (o) return o;
  let c = cache.get(name);
  if (!c) {
    c = draw(name);
    cache.set(name, c);
  }
  return c;
}

function draw(name) {
  const [kind, a, b] = name.split(':');
  if (kind === 'ride') return rideArt(a, Number(b)).toCanvas();
  if (kind === 'mascot') return mascotArt(a).toCanvas();
  if (kind === 'icon') return iconArt(a).toCanvas();
  if (kind === 'card' && a === 'back') return cardBack().toCanvas();
  const park = parkArt(name);
  if (park) return park.toCanvas();
  throw new Error(`No sprite called ${name}`);
}

// ---------- rides (36 × 32 art windows) ----------

function sky(p, land, seed) {
  p.gradient(0, 0, p.w, p.h, SKY_TOP, mix(SKY_LOW, LAND[land], 0.35), 5);
  // A few stars, placed from the seed so each card's sky differs.
  for (let i = 0; i < 4; i++) {
    const x = (seed * 7 + i * 11) % p.w;
    const y = (seed * 3 + i * 5) % 10;
    p.set(x, y, i % 2 ? WHITE : GOLD, false);
  }
}

function ground(p, colour) {
  p.rect(0, p.h - 3, p.w, 3, tone(colour, 0.35), false);
  for (let x = 0; x < p.w; x += 2) p.set(x, p.h - 3, tone(colour, 0.5), false);
}

const headliner = (rank) => rank >= 11 && rank <= 13;

function pennant(p, x, y, rank) {
  p.line(x, y, x, y + 8, tone(GOLD, 0.6));
  p.rect(x + 1, y, 5, 4, GOLD);
  p.set(x + 6, y + 1, GOLD);
  p.set(x + 2, y + 1, rank === 11 ? INK : rank === 12 ? WHITE : '#E2473F', true);
}

function coaster(rank) {
  const p = new Pix(36, 32);
  const c = LAND.thrill;
  sky(p, 'thrill', rank);
  ground(p, c);
  const top = rank === 14 ? 4 : Math.max(6, 24 - rank * 1.4);
  const track = (x) => Math.round(28 - (28 - top) * Math.pow(Math.sin((Math.PI * x) / 35), 1.4));
  const r = new Pix(36, 32);
  // Supports.
  for (let x = 3; x < 34; x += 5) r.line(x, track(x) + 1, x, 28, tone(c, 0.55));
  // Track: rail plus ties.
  for (let x = 0; x < 36; x++) {
    r.set(x, track(x), tone(c, 1.25));
    r.set(x, track(x) + 1, c);
  }
  if (rank === 14) {
    // The Flagship gets a loop.
    r.ring(25, 15, 7, tone(c, 1.25));
    r.ring(25, 15, 6, c);
  }
  // Cars near the crest.
  const cars = Math.min(4, Math.ceil(rank / 3));
  for (let i = 0; i < cars; i++) {
    const x = 11 + i * 5;
    const y = track(x) - 3;
    r.rect(x, y, 4, 3, i % 2 ? GOLD : tone(c, 0.8));
    r.set(x + 1, y - 1, WHITE);
  }
  if (headliner(rank)) pennant(r, 29, 3, rank);
  r.outline();
  return p.stamp(r);
}

function flume(rank) {
  const p = new Pix(36, 32);
  const c = LAND.splash;
  sky(p, 'splash', rank);
  // Water.
  p.dither(0, 24, 36, 8, tone(c, 0.7), c, 0.5);
  for (let x = (rank * 3) % 5; x < 36; x += 5) p.set(x, 24, tone(c, 1.5), false);
  const r = new Pix(36, 32);
  if (rank >= 8 || rank === 14) {
    // A flume trough coming down from the top right.
    for (let x = 18; x < 36; x++) {
      const y = Math.round(4 + (35 - x) * 0.9);
      r.set(x, y, tone(c, 1.3));
      r.set(x, y + 1, tone(c, 0.8));
    }
  }
  // The log boat: one seat per rank (a 7 is a 7-seat log boat).
  const seats = rank > 10 ? 8 : rank;
  const len = Math.min(32, 4 + seats * 3);
  const x0 = Math.round((36 - len) / 2);
  r.rect(x0, 20, len, 4, '#8B5A2B');
  r.rect(x0, 20, len, 1, '#B07A45');
  r.rect(x0 + 1, 23, len - 2, 1, '#5E3A1A');
  for (let i = 0; i < seats; i++) {
    const hx = x0 + 2 + i * 3;
    r.set(hx, 18, ['#F2C9A0', '#C68B5E', '#8D5A3B'][i % 3]);
    r.set(hx, 19, ['#E2473F', GOLD, '#4C8DF6', '#8E4BD1'][i % 4]);
  }
  if (rank === 14) {
    // Flagship: a big splash.
    for (let i = 0; i < 9; i++) r.set(4 + i * 3, 14 - (i % 3) * 3, WHITE);
    r.disc(30, 16, 3, tone(c, 1.4), { shade: false });
  }
  if (headliner(rank)) pennant(r, 3, 6, rank);
  r.outline();
  return p.stamp(r);
}

function carousel(rank) {
  const p = new Pix(36, 32);
  const c = LAND.story;
  sky(p, 'story', rank);
  ground(p, c);
  const r = new Pix(36, 32);
  if (rank === 14) {
    // Flagship: a storybook castle.
    r.rect(8, 12, 20, 16, tone(c, 0.9));
    r.rect(4, 8, 6, 20, c);
    r.rect(26, 8, 6, 20, c);
    for (const tx of [4, 26]) for (let i = 0; i < 4; i++) r.set(tx + 2, 4 + i, '#E2473F'), r.line(tx + 2 - i, 4 + i, tx + 2 + i, 4 + i, '#E2473F');
    r.rect(15, 20, 6, 8, INK);
    for (let i = 0; i < 3; i++) r.set(11 + i * 7, 15, WHITE);
    r.outline();
    return p.stamp(r);
  }
  // Canopy: striped cone.
  for (let y = 0; y < 8; y++) {
    const half = 3 + y * 1.9;
    for (let x = Math.round(18 - half); x <= Math.round(18 + half); x++) r.set(x, 4 + y, Math.floor((x - 18) / 3) % 2 ? '#E2473F' : tone(c, 1.15));
  }
  r.set(18, 2, GOLD);
  r.set(18, 3, GOLD);
  // Platform.
  r.rect(4, 25, 28, 3, tone(c, 0.75));
  r.rect(4, 25, 28, 1, tone(c, 1.2));
  // Poles and horses: more of them for bigger ranks.
  const poles = Math.min(7, Math.max(2, Math.ceil(rank * 0.7)));
  for (let i = 0; i < poles; i++) {
    const x = Math.round(7 + (i * 22) / Math.max(1, poles - 1));
    r.line(x, 12, x, 24, tone(GOLD, 0.8));
    const hy = 16 + ((i + rank) % 2) * 4;
    r.rect(x - 2, hy, 5, 2, i % 2 ? WHITE : '#8E4BD1');
    r.set(x + 2, hy - 1, i % 2 ? WHITE : '#8E4BD1');
  }
  if (headliner(rank)) pennant(r, 28, 0, rank);
  r.outline();
  return p.stamp(r);
}

function hauntedHouse(rank) {
  const p = new Pix(36, 32);
  const c = LAND.midnight;
  sky(p, 'midnight', rank);
  ground(p, c);
  const r = new Pix(36, 32);
  r.disc(29, 6, 3, '#F4E9D2', { shade: false });
  r.set(28, 5, tone('#F4E9D2', 0.8));
  const w = rank === 14 ? 26 : Math.min(26, 12 + rank);
  const h = rank === 14 ? 16 : Math.min(15, 8 + Math.ceil(rank / 2));
  const x0 = Math.round((36 - w) / 2);
  const y0 = 29 - h;
  r.rect(x0, y0, w, h, tone(c, 0.75));
  r.rect(x0, y0, 2, h, c);
  // Roof.
  for (let i = 0; i <= Math.ceil(w / 2) + 1; i++) r.line(x0 - 1 + i, y0 - i * 0.6, x0 + w - i, y0 - i * 0.6, tone(c, 0.5));
  // Lit windows: one per rank (up to the space there is).
  const cols = Math.max(1, Math.floor((w - 4) / 4));
  const count = Math.min(rank > 10 ? 9 : rank, cols * Math.floor((h - 3) / 4));
  for (let i = 0; i < count; i++) {
    const wx = x0 + 3 + (i % cols) * 4;
    const wy = y0 + 2 + Math.floor(i / cols) * 4;
    r.rect(wx, wy, 2, 2, i % 3 === 2 ? '#7CF5C2' : GOLD);
  }
  r.rect(Math.round(x0 + w / 2) - 1, 25, 3, 4, INK);
  if (rank === 14) {
    // Flagship: fireworks over the mansion.
    for (const [fx, fy, col] of [
      [8, 6, '#FF4F8B'],
      [17, 3, GOLD],
    ]) for (let a = 0; a < 8; a++) r.set(fx + Math.round(Math.cos((a * Math.PI) / 4) * 3), fy + Math.round(Math.sin((a * Math.PI) / 4) * 3), col);
  }
  if (headliner(rank)) pennant(r, 3, 2, rank);
  r.outline();
  return p.stamp(r);
}

function rideArt(land, rank) {
  return { thrill: coaster, splash: flume, story: carousel, midnight: hauntedHouse }[land](rank);
}

// ---------- card back ----------

function cardBack() {
  const p = new Pix(46, 64);
  p.gradient(0, 0, 46, 64, '#2A1F5C', '#1B1540', 4);
  p.rect(0, 0, 46, 1, INK, false);
  p.rect(0, 63, 46, 1, INK, false);
  p.rect(0, 0, 1, 64, INK, false);
  p.rect(45, 0, 1, 64, INK, false);
  for (let y = 3; y < 61; y++) {
    p.set(3, y, GOLD, false);
    p.set(42, y, GOLD, false);
  }
  for (let x = 3; x < 43; x++) {
    p.set(x, 3, GOLD, false);
    p.set(x, 60, GOLD, false);
  }
  // A ticket in the middle.
  const t = new Pix(46, 64);
  t.rect(11, 24, 24, 16, '#E2473F');
  t.rect(11, 24, 24, 2, tone('#E2473F', 1.3));
  t.set(11, 31, null);
  for (let y = 26; y < 38; y += 2) t.set(23, y, CREAM);
  t.outline();
  p.stamp(t);
  for (let i = 0; i < 6; i++) p.set(8 + i * 6, 12 + (i % 2) * 2, GOLD, false), p.set(8 + i * 6, 50 - (i % 2) * 2, GOLD, false);
  return p;
}

// ---------- mascots (24 × 24 portraits) ----------

// Each mascot: body colour, skin, and the thing that makes it recognisable.
const LOOKS = {
  ticketTaker: ['#4C8DF6', 'cap', 'ticket'],
  churroCart: ['#D9944A', 'chef', 'churro'],
  splashZone: ['#2BB3B1', 'goggles', 'drop'],
  coasterNerd: ['#E2473F', 'glasses', 'track'],
  storyteller: ['#F2B33D', 'bow', 'book'],
  nightOwl: ['#8E4BD1', 'ears', 'moon'],
  queueManager: ['#5B7C99', 'cap', 'rope'],
  twinSpinners: ['#FF4F8B', 'propeller', 'cup'],
  parkingLot: ['#7A8A99', 'cone', 'car'],
  rainPoncho: ['#F2D23D', 'hood', 'drop'],
  ridePhotographer: ['#3A3A52', 'beret', 'camera'],
  seasonPassHolder: ['#2BB36B', 'cap', 'pass'],
  giftShop: ['#C2384F', 'bow', 'bag'],
  liftHill: ['#B8562B', 'helmet', 'chain'],
  lostAndFound: ['#9C7A5A', 'deerstalker', 'key'],
  characterGreeter: ['#F28FB8', 'ears', 'wave'],
  fastPass: ['#7CF5C2', 'visor', 'bolt'],
  fireworksTech: ['#3A2463', 'goggles', 'rocket'],
  parkPlanner: ['#2B7F8E', 'hardhat', 'plan'],
  hauntedHost: ['#C8C8E0', 'tophat', 'candle'],
  nightParade: ['#4A2E8F', 'crown', 'star'],
  mechanic: ['#3E6A9E', 'cap', 'wrench'],
  theFounder: ['#B8862B', 'tophat', 'cane'],
  grandMarshal: ['#E2473F', 'shako', 'baton'],
};

function mascotArt(id) {
  const [body, hat, item] = LOOKS[id] ?? ['#888888', 'cap', 'star'];
  const p = new Pix(24, 24);
  // Body and head.
  p.disc(12, 20, 7, tone(body, 0.85));
  p.disc(12, 12, 7, body);
  // Face.
  p.rect(9, 11, 2, 2, WHITE);
  p.rect(14, 11, 2, 2, WHITE);
  p.set(10, 12, INK);
  p.set(15, 12, INK);
  p.line(10, 16, 14, 16, INK);
  p.set(9, 15, INK);
  p.set(15, 15, INK);
  p.set(8, 14, tone('#FF4F8B', 1.2));
  p.set(16, 14, tone('#FF4F8B', 1.2));
  hatArt(p, hat, body);
  itemArt(p, item);
  return p.outline();
}

function hatArt(p, hat, body) {
  const dark = tone(body, 0.6);
  switch (hat) {
    case 'cap':
      p.rect(6, 4, 12, 3, dark);
      p.rect(14, 6, 6, 1, dark);
      break;
    case 'chef':
      p.disc(12, 3, 3, WHITE, { shade: false });
      p.rect(8, 4, 8, 3, WHITE);
      break;
    case 'goggles':
      p.rect(6, 8, 12, 1, INK);
      p.rect(8, 7, 3, 3, '#7CF5C2');
      p.rect(13, 7, 3, 3, '#7CF5C2');
      break;
    case 'glasses':
      p.rect(8, 10, 3, 1, INK);
      p.rect(13, 10, 3, 1, INK);
      p.set(11, 11, INK);
      p.set(12, 11, INK);
      break;
    case 'bow':
      p.rect(9, 3, 2, 3, '#E2473F');
      p.rect(13, 3, 2, 3, '#E2473F');
      p.set(11, 4, '#E2473F');
      p.set(12, 4, '#E2473F');
      break;
    case 'ears':
      p.disc(6, 5, 2, body, { shade: false });
      p.disc(18, 5, 2, body, { shade: false });
      break;
    case 'propeller':
      p.rect(7, 4, 10, 2, '#E2473F');
      p.line(8, 2, 16, 2, GOLD);
      p.set(12, 3, INK);
      break;
    case 'cone':
      for (let i = 0; i < 4; i++) p.line(12 - i, 1 + i, 12 + i, 1 + i, '#FF8A3D');
      p.rect(8, 5, 9, 1, WHITE);
      break;
    case 'hood':
      p.ring(12, 12, 8, tone(body, 0.8));
      p.rect(6, 3, 12, 2, tone(body, 0.8));
      break;
    case 'beret':
      p.rect(7, 4, 10, 2, '#E2473F');
      p.set(12, 3, '#E2473F');
      break;
    case 'helmet':
    case 'hardhat':
      p.rect(6, 3, 12, 3, hat === 'hardhat' ? GOLD : '#E2473F');
      p.rect(5, 6, 14, 1, hat === 'hardhat' ? tone(GOLD, 0.7) : tone('#E2473F', 0.7));
      break;
    case 'deerstalker':
      p.rect(6, 3, 12, 3, '#9C7A5A');
      p.set(5, 6, '#9C7A5A');
      p.set(18, 6, '#9C7A5A');
      break;
    case 'visor':
      p.rect(6, 5, 12, 1, '#7CF5C2');
      p.rect(15, 6, 5, 1, '#7CF5C2');
      break;
    case 'tophat':
      p.rect(8, 0, 8, 5, INK);
      p.rect(6, 5, 12, 1, INK);
      p.rect(8, 3, 8, 1, '#E2473F');
      break;
    case 'crown':
      p.rect(7, 3, 10, 2, GOLD);
      for (const x of [7, 11, 16]) p.set(x, 2, GOLD);
      p.set(12, 3, '#FF4F8B');
      break;
    case 'shako':
      p.rect(8, 0, 8, 5, '#E2473F');
      p.rect(8, 4, 8, 1, GOLD);
      p.set(12, 0, WHITE);
      break;
  }
}

function itemArt(p, item) {
  switch (item) {
    case 'ticket':
      p.rect(16, 17, 6, 4, '#E2473F');
      p.set(18, 18, CREAM);
      break;
    case 'churro':
      p.line(16, 22, 21, 15, '#D9944A');
      p.line(17, 22, 22, 15, tone('#D9944A', 0.7));
      break;
    case 'drop':
      p.disc(19, 19, 2, '#4C8DF6');
      p.set(19, 16, '#4C8DF6');
      break;
    case 'track':
      p.line(15, 22, 22, 17, '#E2473F');
      p.line(15, 23, 22, 18, tone('#E2473F', 0.6));
      break;
    case 'book':
      p.rect(16, 17, 6, 5, '#8E4BD1');
      p.line(19, 17, 19, 21, CREAM);
      break;
    case 'moon':
      p.disc(20, 4, 2, CREAM, { shade: false });
      break;
    case 'rope':
      p.line(14, 21, 22, 21, '#E2473F');
      p.rect(21, 17, 1, 5, GOLD);
      break;
    case 'cup':
      p.rect(16, 18, 6, 4, '#2BB3B1');
      p.rect(15, 18, 8, 1, tone('#2BB3B1', 1.3));
      break;
    case 'car':
      p.rect(15, 19, 8, 3, '#4C8DF6');
      p.set(16, 22, INK);
      p.set(21, 22, INK);
      break;
    case 'camera':
      p.rect(15, 17, 7, 5, INK);
      p.disc(18, 19, 1, '#7CF5C2', { shade: false });
      break;
    case 'pass':
      p.rect(16, 16, 5, 7, WHITE);
      p.rect(16, 16, 5, 2, '#2BB36B');
      break;
    case 'bag':
      p.rect(15, 18, 7, 5, '#C2384F');
      p.ring(18, 17, 2, GOLD);
      break;
    case 'chain':
      for (let i = 0; i < 4; i++) p.set(16 + i * 2, 22 - i * 2, '#B8B8C8');
      break;
    case 'key':
      p.disc(17, 18, 1, GOLD, { shade: false });
      p.line(18, 19, 22, 22, GOLD);
      break;
    case 'wave':
      p.rect(18, 13, 3, 5, '#F28FB8');
      p.rect(17, 12, 5, 1, WHITE);
      break;
    case 'bolt':
      p.line(20, 15, 17, 19, GOLD);
      p.line(17, 19, 21, 19, GOLD);
      p.line(21, 19, 18, 23, GOLD);
      break;
    case 'rocket':
      p.rect(18, 15, 3, 6, '#E2473F');
      p.set(19, 14, WHITE);
      p.set(19, 22, GOLD);
      break;
    case 'plan':
      p.rect(15, 17, 7, 5, '#4C8DF6');
      p.line(16, 20, 21, 18, WHITE);
      break;
    case 'candle':
      p.rect(19, 17, 2, 5, CREAM);
      p.set(19, 16, GOLD);
      p.set(20, 15, '#FF8A3D');
      break;
    case 'star':
      p.line(19, 14, 19, 20, GOLD);
      p.line(16, 17, 22, 17, GOLD);
      p.set(17, 15, GOLD);
      p.set(21, 19, GOLD);
      break;
    case 'wrench':
      p.line(16, 22, 21, 17, '#B8B8C8');
      p.ring(21, 16, 1, '#B8B8C8');
      break;
    case 'cane':
      p.line(20, 14, 20, 23, INK);
      p.set(19, 14, GOLD);
      p.set(21, 14, GOLD);
      break;
    case 'baton':
      p.line(15, 22, 22, 15, WHITE);
      p.set(22, 14, GOLD);
      break;
  }
}

// ---------- icons (16 × 16) ----------

function iconArt(id) {
  const p = new Pix(16, 16);
  if (id === 'blueprint') {
    p.rect(2, 3, 12, 10, '#2B7F8E');
    for (let x = 4; x < 14; x += 3) p.line(x, 4, x, 12, tone('#2B7F8E', 1.5));
    for (let y = 5; y < 13; y += 3) p.line(3, y, 13, y, tone('#2B7F8E', 1.5));
    p.disc(2, 8, 2, tone('#2B7F8E', 0.7));
  } else if (id === 'plan') {
    p.rect(2, 3, 12, 10, CREAM);
    p.line(3, 11, 6, 6, '#E2473F');
    p.line(6, 6, 9, 10, '#E2473F');
    p.line(9, 10, 13, 4, '#E2473F');
  } else if (id === 'fireworks') {
    for (let a = 0; a < 8; a++) p.line(8, 8, 8 + Math.round(Math.cos((a * Math.PI) / 4) * 6), 8 + Math.round(Math.sin((a * Math.PI) / 4) * 6), a % 2 ? GOLD : '#FF4F8B');
    p.set(8, 8, WHITE);
  } else if (id === 'pack') {
    p.rect(3, 5, 10, 9, '#C2384F');
    p.rect(3, 5, 10, 2, tone('#C2384F', 1.3));
    p.ring(8, 4, 2, GOLD);
    p.rect(7, 8, 2, 4, GOLD);
  } else if (id === 'voucher') {
    p.rect(1, 4, 14, 8, GOLD);
    p.set(1, 8, null);
    p.set(14, 8, null);
    for (let y = 5; y < 12; y += 2) p.set(10, y, tone(GOLD, 0.6));
    p.rect(3, 6, 5, 1, tone(GOLD, 0.5));
    p.rect(3, 9, 4, 1, tone(GOLD, 0.5));
  } else if (id === 'ticket') {
    p.rect(2, 5, 12, 6, '#E2473F');
    for (let y = 5; y < 11; y += 2) p.set(9, y, CREAM);
  } else throw new Error(`No icon ${id}`);
  return p.outline();
}

// ---------- whole cards (46 × 64), composed from the pieces above ----------

const ENH_MARK = {
  neon: '#FF4F8B',
  goldTrim: GOLD,
  vip: '#8E4BD1',
  animatronic: '#7CF5C2',
  fastLane: '#FF8A3D',
};
const STAMP_COLOUR = { red: '#E2473F', gold: GOLD, blue: '#4C8DF6', purple: '#8E4BD1' };
const cardCache = new Map();

/** A finished 46 × 64 card face for a ride card (cached by its look). */
export function cardFace(card) {
  const key = `${atlasVersion()}|${card.rank}|${card.land}|${card.enhancement ?? ''}|${card.edition ?? ''}|${card.stamp ?? ''}`;
  let c = cardCache.get(key);
  if (c) return c;
  c = makeCanvas(46, 64);
  const g = c.getContext('2d');
  const concrete = card.enhancement === 'concrete';
  const r = RANK_BY_NUMBER[card.rank];
  const land = LAND[card.land];
  // Stock and frame.
  g.fillStyle = concrete ? '#A8A4B0' : CREAM;
  g.fillRect(0, 0, 46, 64);
  if (concrete) {
    g.fillStyle = '#8A8696';
    for (let i = 0; i < 40; i++) g.fillRect((i * 17) % 44 + 1, (i * 29) % 62 + 1, 1, 1);
  }
  g.fillStyle = INK;
  g.fillRect(0, 0, 46, 1);
  g.fillRect(0, 63, 46, 1);
  g.fillRect(0, 0, 1, 64);
  g.fillRect(45, 0, 1, 64);
  if (r.headliner && !concrete) {
    g.fillStyle = GOLD;
    g.fillRect(2, 2, 42, 1);
    g.fillRect(2, 61, 42, 1);
    g.fillRect(2, 2, 1, 60);
    g.fillRect(43, 2, 1, 60);
  }
  if (!concrete) {
    // Rank and land pip, top left.
    drawText(g, r.short ?? r.label, 4, 4, { colour: INK, outline: false });
    g.fillStyle = land;
    g.fillRect(36, 4, 6, 6);
    g.fillStyle = INK;
    g.fillRect(36, 10, 6, 1);
    g.fillRect(42, 4, 1, 7);
    // Art window.
    g.fillStyle = INK;
    g.fillRect(4, 13, 38, 34);
    g.drawImage(sprite(`ride:${card.land}:${card.rank}`), 5, 14);
  } else {
    drawText(g, 'SLAB', 23, 26, { colour: WHITE, align: 'center' });
  }
  // Guests plate.
  g.fillStyle = '#4C8DF6';
  g.fillRect(9, 50, 28, 10);
  g.fillStyle = INK;
  g.fillRect(9, 60, 28, 1);
  drawText(g, concrete ? '+50' : `+${r.guests}`, 23, 51, { colour: WHITE, align: 'center' });
  // Enhancement: a coloured edge plus its letter.
  if (card.enhancement && ENH_MARK[card.enhancement]) {
    g.fillStyle = ENH_MARK[card.enhancement];
    g.fillRect(1, 1, 44, 1);
    g.fillRect(1, 62, 44, 1);
    g.fillRect(1, 1, 1, 62);
    g.fillRect(44, 1, 1, 62);
    const letter = { neon: 'N', goldTrim: '$', vip: 'V', animatronic: 'A', fastLane: '>' }[card.enhancement];
    drawText(g, letter, 3, 51, { colour: ENH_MARK[card.enhancement] });
  }
  // Edition: a sheen over the art window.
  if (card.edition) {
    const col = { holo: '#7CF5C2', nightLights: GOLD, prism: '#FF4F8B' }[card.edition];
    g.globalAlpha = 0.45;
    g.fillStyle = col;
    for (let i = -32; i < 38; i += 6) for (let y = 0; y < 32; y++) if (i + y >= 0 && i + y < 36 && y % 2 === 0) g.fillRect(5 + i + y, 14 + y, 1, 1);
    g.globalAlpha = 1;
  }
  if (card.stamp) {
    g.fillStyle = INK;
    g.fillRect(37, 52, 7, 7);
    g.fillStyle = STAMP_COLOUR[card.stamp];
    g.fillRect(38, 53, 5, 5);
  }
  cardCache.set(key, c);
  return c;
}
