// Draws the game onto the 270 × 480 internal canvas and returns the tap targets
// ("hits") for this frame. Placeholder look: flat boxes in the doc's palette and canvas
// text. The pixel art, CRT shader and animated background replace this in Milestone 4.
//
// render() returns [{ id, rect, ...data }], topmost last. main.js hit-tests against it,
// so input always matches exactly what is on screen.

import { LANDS, RANK_BY_NUMBER, ENHANCEMENTS, EDITIONS, STAMPS } from '../../data/rides.js';
import { MASCOT_BY_ID } from '../../data/mascots.js';
import { COMBO_BY_ID, comboBase } from '../../data/combos.js';
import { DAY_KINDS, WEEKS } from '../../data/weeks.js';
import { CONSUMABLE_BY_ID, BLUEPRINTS, PLANS, FIREWORKS } from '../../data/consumables.js';
import { MASCOTS } from '../../data/mascots.js';
import { BOSSES, FINAL_BOSSES } from '../../data/bosses.js';
import { PARKS, PARK_BY_ID } from '../../data/parks.js';
import { CROWD_LEVELS } from '../../data/crowd.js';
import { PACK_BY_ID, VOUCHER_BY_ID, TAG_BY_ID, ECONOMY } from '../../data/shop.js';
import * as R from '../engine/run.js';
import * as L from './layout.js';
import { drawText, textWidth } from '../gfx/font.js';
import { sprite, cardFace } from '../gfx/sprites.js';
import { drawSkyline } from './skyline.js';
import { displayOrder, canPlay, canClose, shownAttendance, focusActions, FLY_MS } from './game.js';

export const PALETTE = {
  skyTop: '#1B1540',
  skyBottom: '#3A2463',
  guests: '#4C8DF6',
  thrill: '#FF4F8B',
  card: '#F4E9D2',
  ink: '#120E1F',
  light: '#FFF6E6',
  gold: '#F2B33D',
  dim: '#7A6CA0',
  panel: '#241A4A',
};
const LAND_COLOUR = Object.fromEntries(LANDS.map((l) => [l.id, l.colour]));
const LAND_NAME = Object.fromEntries(LANDS.map((l) => [l.id, l.name]));
const KIND_COLOUR = { blueprint: '#2B7F8E', plan: '#4C8DF6', fireworks: '#D9417A', mascot: PALETTE.card, pack: '#C2384F', voucher: '#B8862B' };
const RARITY_COLOUR = { common: '#8FA3BF', uncommon: '#4CB86B', rare: '#E2473F', legendary: '#B46BE8' };

/**
 * Pixel text (src/gfx/font.js). `size` is the old canvas font size, mapped to a whole
 * scale: up to 9 → 1×, up to 14 → 2×, larger → 3×. `maxWidth` steps the scale down
 * until the text fits.
 */
function text(g, str, x, y, { size = 8, colour = PALETTE.light, align = 'left', outline = true, maxWidth = null } = {}) {
  let scale = size <= 9 ? 1 : size <= 14 ? 2 : 3;
  if (maxWidth) while (scale > 1 && textWidth(String(str), scale) > maxWidth) scale--;
  drawText(g, str, x, y, { scale, colour, align, outline });
}

/** Splits text into lines of at most `max` characters, on word boundaries. */
export function wrap(str, max) {
  const lines = [];
  let line = '';
  for (const word of String(str).split(' ')) {
    if (line && (line + ' ' + word).length > max) {
      lines.push(line);
      line = word;
    } else line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

function box(g, x, y, w, h, fill, stroke = PALETTE.ink) {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  g.strokeStyle = stroke;
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

export const fmt = (n) => (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(1));

// ---------- describing things (for the info panel) ----------

export function describeCard(card) {
  if (card.enhancement === 'concrete') return { title: 'Concrete slab', lines: ['+50 Guests; no rank or land; always scores'] };
  const r = RANK_BY_NUMBER[card.rank];
  const extras = [
    card.enhancement && `${ENHANCEMENTS[card.enhancement].name}`,
    card.edition && `${EDITIONS[card.edition].name}`,
    card.stamp && `${STAMPS[card.stamp].name}`,
  ].filter(Boolean);
  return { title: `${r.label} of ${LAND_NAME[card.land]}`, lines: [`+${r.guests} Guests`, ...(extras.length ? [extras.join(', ')] : [])] };
}

function describeMascot(m) {
  const def = MASCOT_BY_ID[m.id];
  const lines = [def.text];
  if (m.id === 'churroCart') lines.push(`Now: +${m.state.guests} Guests`);
  if (m.id === 'seasonPassHolder') lines.push(`Now: +${m.state.thrill} Thrill`);
  if (m.edition) lines.push(`${EDITIONS[m.edition].name} edition`);
  if (m.rented) lines.push(`Rented: goes home in ${m.rented} day${m.rented > 1 ? 's' : ''}`);
  return { title: def.name, subtitle: def.rarity.toUpperCase(), subColour: RARITY_COLOUR[def.rarity], lines };
}

function describeConsumable(id, run) {
  const c = CONSUMABLE_BY_ID[id];
  const lines = [c.text];
  if (c.kind === 'plan') {
    const lvl = run.comboLevels[c.combo] ?? 1;
    const b = comboBase(c.combo, lvl);
    lines.push(`${COMBO_BY_ID[c.combo].name} is level ${lvl}: ${b.guests} × ${b.thrill}`);
  }
  if (c.cards) lines.push(`Select ${c.cards[0] === c.cards[1] ? c.cards[0] : `${c.cards[0]}–${c.cards[1]}`} card${c.cards[1] > 1 ? 's' : ''} in your queue, then Use.`);
  const kind = { blueprint: 'BLUEPRINT', plan: 'ATTRACTION PLAN', fireworks: 'FIREWORKS' }[c.kind];
  return { title: c.name, subtitle: kind, subColour: KIND_COLOUR[c.kind], lines };
}

function describeFocus(game) {
  const f = game.focus;
  const run = game.run;
  if (f.type === 'mascot') return describeMascot(run.mascots[f.index]);
  if (f.type === 'consumable') return describeConsumable(run.consumables[f.index], run);
  if (f.type === 'shelf') {
    const item = run.shop.shelf[f.index];
    const d = item.mascot ? describeMascot(item.mascot) : describeConsumable(item.id, run);
    return { ...d, price: item.price };
  }
  if (f.type === 'pack') {
    const p = PACK_BY_ID[run.shop.packs[f.index].pack];
    return { title: p.name, subtitle: 'SOUVENIR PACK', subColour: KIND_COLOUR.pack, lines: [p.text], price: R.priceOf(run, p.price) };
  }
  if (f.type === 'voucher') {
    const v = VOUCHER_BY_ID[run.shop.voucher];
    return { title: v.name, subtitle: 'PARK UPGRADE', subColour: KIND_COLOUR.voucher, lines: [v.text, 'Permanent for this run'], price: R.priceOf(run, v.price) };
  }
  if (f.type === 'choice') {
    const ch = run.pack.choices[f.index];
    if (ch.card) return { ...describeCard(ch.card), subtitle: 'RIDE CARD', subColour: LAND_COLOUR[ch.card.land] };
    if (ch.mascot) return describeMascot(ch.mascot);
    return describeConsumable(ch.id, run);
  }
  return { title: '', lines: [] };
}

// ---------- pieces ----------

export function drawCard(g, card, x, y, { selected = false, dim = false, squash = 0 } = {}) {
  g.globalAlpha = dim ? 0.45 : 1;
  const img = card.faceDown ? sprite('card:back') : cardFace(card);
  // Squash: a few pixels wider and shorter for a moment after it's picked, feet planted.
  const sx = Math.round(squash * 4);
  const sy = Math.round(squash * 5);
  if (sx || sy) g.drawImage(img, Math.round(x) - sx / 2, Math.round(y) + sy, L.CARD_W + sx, L.CARD_H - sy);
  else g.drawImage(img, Math.round(x), Math.round(y));
  if (card.stuck) {
    g.strokeStyle = '#E2473F';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x + 4, y + 4);
    g.lineTo(x + L.CARD_W - 4, y + L.CARD_H - 4);
    g.stroke();
    text(g, 'STUCK', x + L.CARD_W / 2, y + 2, { size: 6, align: 'center', colour: '#E2473F' });
  }
  if (selected) {
    g.strokeStyle = PALETTE.light;
    g.lineWidth = 2;
    g.strokeRect(x - 1, y - 1, L.CARD_W + 2, L.CARD_H + 2);
  }
  g.globalAlpha = 1;
}

function drawMascotTile(g, m, x, y, { selected = false } = {}) {
  const def = MASCOT_BY_ID[m.id];
  box(g, x, y, L.TILE, L.TILE, PALETTE.card, selected ? PALETTE.light : PALETTE.ink);
  g.fillStyle = RARITY_COLOUR[def.rarity];
  g.fillRect(x + 2, y + 2, L.TILE - 4, 2);
  g.drawImage(sprite(`mascot:${m.id}`), x + 6, y + 7);
  if (m.edition) {
    g.fillStyle = { holo: '#7CF5C2', nightLights: PALETTE.gold, prism: PALETTE.thrill, seasonPass: '#4CB86B' }[m.edition];
    g.fillRect(x + 2, y + L.TILE - 4, L.TILE - 4, 2);
  }
}

const ICON = { blueprint: 'icon:blueprint', plan: 'icon:plan', fireworks: 'icon:fireworks', pack: 'icon:pack', voucher: 'icon:voucher' };

function drawItemTile(g, x, y, w, h, kind, title, price, mascotId = null) {
  box(g, x, y, w, h, kind === 'mascot' ? PALETTE.card : KIND_COLOUR[kind]);
  if (mascotId) g.drawImage(sprite(`mascot:${mascotId}`), x + Math.round((w - 24) / 2), y + 5);
  else g.drawImage(sprite(ICON[kind]), x + Math.round((w - 16) / 2), y + 7);
  wrap(title, 9)
    .slice(0, 3)
    .forEach((line, k) => text(g, line, x + w / 2, y + 31 + k * 10, { size: 7, align: 'center', colour: kind === 'mascot' ? PALETTE.ink : PALETTE.light, outline: kind !== 'mascot' }));
  if (price != null) {
    box(g, x + w / 2 - 14, y + h - 4, 28, 12, PALETTE.gold);
    text(g, `${price}T`, x + w / 2, y + h - 2, { size: 8, align: 'center', colour: PALETTE.ink, outline: false });
  }
}

function drawButton(g, r, label, enabled, colour) {
  box(g, r.x, r.y, r.w, r.h, enabled ? colour : '#2E2552');
  const scale = textWidth(label, 2) <= r.w - 6 && r.h >= 26 ? 2 : 1;
  text(g, label, r.x + r.w / 2, r.y + Math.round(r.h / 2) - (scale === 2 ? 7 : 4), { size: scale === 2 ? 10 : 8, align: 'center', colour: enabled ? PALETTE.light : PALETTE.dim });
}

// ---------- shared chrome ----------

function drawBackground(g, game, time) {
  const d = game.run.day;
  const last = game.run.phase === 'day' && d?.showtimesLeft === 1 && d.status === 'playing';
  const grad = g.createLinearGradient(0, 0, 0, L.H);
  grad.addColorStop(0, last ? '#3A1030' : PALETTE.skyTop);
  grad.addColorStop(1, last ? '#5A1838' : PALETTE.skyBottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, L.W, L.H);
  for (let i = 0; i < 24; i++) {
    const x = (i * 97 + time * 0.006 * (1 + (i % 3))) % L.W;
    const y = (i * 53) % L.H;
    g.globalAlpha = 0.15 + 0.1 * Math.sin(time / 400 + i);
    g.fillStyle = i % 2 ? PALETTE.gold : PALETTE.thrill;
    g.fillRect(Math.floor(x), y, 2, 2);
  }
  g.globalAlpha = 1;
}

function drawHeader(g, game) {
  const run = game.run;
  text(g, `WEEK ${run.week}/${R.WEEK_COUNT} · ${DAY_KINDS[run.dayIndex].name.toUpperCase()}`, 12, L.HEADER_Y, { size: 8 });
  const t = run.tickets + (run.day && run.phase === 'day' ? run.day.ticketsEarned - run.day.ticketsSpent : 0);
  text(g, `${t} TICKETS`, L.W - 24, L.HEADER_Y, { size: 8, align: 'right', colour: PALETTE.gold });
  drawGear(g, L.GEAR.x + 2, L.GEAR.y + 2);
}

/** A small 8 × 8 gear icon. */
function drawGear(g, x, y) {
  const rows = ['..#..#..', '.######.', '.##..##.', '##....##', '##....##', '.##..##.', '.######.', '..#..#..'];
  g.fillStyle = PALETTE.light;
  rows.forEach((r, j) => [...r].forEach((ch, i) => ch === '#' && g.fillRect(x + i, y + j, 1, 1)));
}

// ---------- settings ----------

function drawSettings(g, game, hits) {
  const st = game.settings;
  g.fillStyle = 'rgba(18,14,31,0.75)';
  g.fillRect(0, 0, L.W, L.H);
  const p = L.SETTINGS;
  box(g, p.x, p.y, p.w, p.h, PALETTE.panel, PALETTE.gold);
  text(g, 'SETTINGS', L.W / 2, p.y + 10, { size: 12, align: 'center', colour: PALETTE.gold });
  const row = (i, label) => {
    const y = p.y + 40 + i * 44;
    text(g, label, p.x + 12, y, { size: 8, colour: PALETTE.dim });
    return y + 12;
  };
  const choice = (id, label, x, y, w, on) => {
    const r = { x, y, w, h: 22 };
    box(g, r.x, r.y, r.w, r.h, on ? '#C2384F' : '#2E2552', on ? PALETTE.gold : PALETTE.ink);
    text(g, label, x + w / 2, y + 7, { size: 8, align: 'center', colour: on ? PALETTE.light : PALETTE.dim });
    hits.push({ id, rect: r });
  };
  let y = row(0, 'SCREEN EFFECT');
  ['off', 'low', 'full'].forEach((v, i) => choice(`set:crt:${v}`, v.toUpperCase(), p.x + 12 + i * 70, y, 64, st.crt === v));
  y = row(1, 'MOTION');
  choice('set:motion:full', 'FULL', p.x + 12, y, 99, !st.reducedMotion);
  choice('set:motion:reduced', 'REDUCED', p.x + 117, y, 99, st.reducedMotion);
  for (const [i, key, label] of [
    [2, 'music', 'MUSIC'],
    [3, 'sfx', 'SOUND'],
  ]) {
    y = row(i, label);
    choice(`set:${key}:-`, '-', p.x + 12, y, 40, false);
    text(g, `${Math.round(st[key] * 100)}%`, p.x + p.w / 2, y + 4, { size: 10, align: 'center' });
    choice(`set:${key}:+`, '+', p.x + p.w - 52, y, 40, false);
  }
  drawButton(g, L.SETTINGS_DONE, 'DONE', true, '#C2384F');
  hits.push({ id: 'set:close', rect: L.SETTINGS_DONE });
  drawButton(g, L.SETTINGS_MAP, 'PARK MAP', true, '#2B7F8E');
  hits.push({ id: 'map', rect: L.SETTINGS_MAP });
  drawButton(g, L.SETTINGS_ABANDON, 'NEW RUN', true, '#5A4C80');
  hits.push({ id: 'abandon', rect: L.SETTINGS_ABANDON });
}

// ---------- Park Map: the collection ----------

/** The map's districts: what each building stands for and where it sits. */
export const MAP_DISTRICTS = [
  { name: 'MASCOT ALLEY', kind: 'mascots', building: () => 'booth', items: MASCOTS, cols: 8, y: 36 },
  {
    name: 'WORKSHOPS',
    kind: 'consumables',
    building: (it) => `kiosk-${it.kind}`,
    items: [...BLUEPRINTS, ...PLANS, ...FIREWORKS],
    cols: 9,
    y: 126,
  },
  { name: 'EVENT GROUNDS', kind: 'bosses', building: () => 'tent', items: [...BOSSES, ...FINAL_BOSSES], cols: 8, y: 238 },
  { name: 'MAIN GATES', kind: 'parks', building: () => 'gate', items: PARKS, cols: 6, y: 306 },
];
const MAP_PITCH = { x: 27, y: 22 };

export function mapTotals(profile) {
  const total = MAP_DISTRICTS.reduce((n, d) => n + d.items.length, 0);
  const found = MAP_DISTRICTS.reduce((n, d) => n + d.items.filter((it) => profile.found[d.kind].includes(it.id)).length, 0);
  return { found, total };
}

function drawMap(g, game, hits) {
  const prof = game.profile;
  // Grass, with sandy paths between the districts.
  g.fillStyle = '#1E3A2A';
  g.fillRect(0, 0, L.W, L.H);
  g.fillStyle = '#2A4A34';
  for (let y = 0; y < L.H; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < L.W; x += 4) g.fillRect(x, y, 1, 1);
  const { found, total } = mapTotals(prof);
  text(g, 'PARK MAP', 12, 8, { size: 12, colour: PALETTE.gold });
  text(g, `${found}/${total} FOUND`, L.W - 12, 12, { size: 8, align: 'right' });
  for (const d of MAP_DISTRICTS) {
    const rows = Math.ceil(d.items.length / d.cols);
    const w = d.cols * MAP_PITCH.x;
    const x0 = Math.round((L.W - w) / 2);
    g.fillStyle = '#C9B48F';
    g.fillRect(x0 - 4, d.y + 10, w + 6, rows * MAP_PITCH.y + 4);
    g.fillStyle = '#B39E78';
    g.fillRect(x0 - 4, d.y + 10 + rows * MAP_PITCH.y + 4, w + 6, 1);
    text(g, d.name, x0 - 4, d.y, { size: 7, colour: PALETTE.light });
    d.items.forEach((it, i) => {
      const x = x0 + (i % d.cols) * MAP_PITCH.x + 3;
      const y = d.y + 13 + Math.floor(i / d.cols) * MAP_PITCH.y;
      const lit = prof.found[d.kind].includes(it.id);
      g.drawImage(sprite(`building:${d.building(it)}${lit ? '' : ':dark'}`), x, y);
      const focused = game.mapFocus?.kind === d.kind && game.mapFocus.id === it.id;
      if (focused) {
        g.strokeStyle = PALETTE.light;
        g.strokeRect(x - 1.5, y - 1.5, 19, 19);
      }
      hits.push({ id: `mapItem:${d.kind}:${it.id}`, rect: { x: x - 3, y: y - 2, w: MAP_PITCH.x, h: MAP_PITCH.y } });
    });
  }
  // What the tapped building is.
  const p = L.MAP_INFO;
  box(g, p.x, p.y, p.w, p.h, PALETTE.panel, PALETTE.gold);
  const f = game.mapFocus;
  if (!f) text(g, 'Tap a building. Lit ones are things you have found.', L.W / 2, p.y + 16, { size: 7, align: 'center', outline: false, maxWidth: p.w - 8 });
  else {
    const d = MAP_DISTRICTS.find((x) => x.kind === f.kind);
    const it = d.items.find((x) => x.id === f.id);
    if (!prof.found[f.kind].includes(f.id)) {
      text(g, '???', L.W / 2, p.y + 8, { size: 10, align: 'center', colour: PALETTE.dim });
      text(g, f.kind === 'parks' ? `Unlock: ${it.unlockText}` : 'Not found yet', L.W / 2, p.y + 28, { size: 8, align: 'center', colour: PALETTE.dim });
    } else {
      text(g, it.name, L.W / 2, p.y + 6, { size: 10, align: 'center', maxWidth: p.w - 8, colour: PALETTE.gold });
      wrap(it.text ?? '', 40).slice(0, 2).forEach((l, i) => text(g, l, L.W / 2, p.y + 26 + i * 11, { size: 7, align: 'center', outline: false }));
    }
  }
  const stats = `Runs ${prof.runs} · Wins ${prof.wins} · Best week ${prof.bestWeek}`;
  text(g, stats, L.W / 2, L.MAP_BACK.y - 14, { size: 7, align: 'center', colour: PALETTE.dim, outline: false });
  drawButton(g, L.MAP_BACK, 'BACK', true, '#C2384F');
  hits.push({ id: 'mapBack', rect: L.MAP_BACK });
}

// ---------- new run: choose a park and Crowd Level ----------

function drawPicker(g, game, hits) {
  const pk = game.picker;
  const prof = game.profile;
  const park = PARKS[pk.park];
  const open = prof.parks.includes(park.id);
  g.fillStyle = PALETTE.ink;
  g.fillRect(0, 0, L.W, L.H);
  text(g, 'NEW RUN', L.W / 2, 40, { size: 18, align: 'center', colour: PALETTE.gold });
  const arrows = (id, y) => {
    for (const [dir, x, label] of [
      ['-', 12, '<'],
      ['+', L.W - 40, '>'],
    ]) {
      const r = { x, y, w: 28, h: 28 };
      box(g, r.x, r.y, r.w, r.h, '#2E2552');
      text(g, label, x + 14, y + 7, { size: 12, align: 'center' });
      hits.push({ id: `nr:${id}:${dir}`, rect: r });
    }
  };
  // The park.
  const p = L.PICKER_PARK;
  box(g, p.x, p.y, p.w, p.h, PALETTE.panel, open ? PALETTE.gold : PALETTE.dim);
  text(g, `PARK ${pk.park + 1}/${PARKS.length}`, L.W / 2, p.y + 8, { size: 7, align: 'center', colour: PALETTE.dim });
  text(g, park.name.toUpperCase(), L.W / 2, p.y + 22, { size: 12, align: 'center', maxWidth: p.w - 70, colour: open ? PALETTE.light : PALETTE.dim });
  wrap(park.text, 34).forEach((l, i) => text(g, l, L.W / 2, p.y + 50 + i * 12, { size: 8, align: 'center', colour: open ? PALETTE.light : PALETTE.dim }));
  text(g, open ? `Deck ${park.deck().length} rides` : `LOCKED: ${park.unlockText}`, L.W / 2, p.y + p.h - 18, { size: 8, align: 'center', colour: open ? PALETTE.dim : PALETTE.thrill });
  arrows('park', p.y + 18);
  // The Crowd Level.
  const c = L.PICKER_CROWD;
  const lvl = CROWD_LEVELS[pk.crowd - 1];
  box(g, c.x, c.y, c.w, c.h, PALETTE.panel);
  text(g, `CROWD LEVEL ${pk.crowd}`, L.W / 2, c.y + 10, { size: 10, align: 'center', colour: PALETTE.gold });
  text(g, lvl.name, L.W / 2, c.y + 30, { size: 8, align: 'center' });
  const rules = pk.crowd === 1 ? [lvl.text] : CROWD_LEVELS.slice(1, pk.crowd).map((l) => l.text);
  rules.forEach((l, i) => text(g, l, L.W / 2, c.y + 46 + i * 11, { size: 7, align: 'center', colour: PALETTE.dim, outline: false, maxWidth: c.w - 8 }));
  text(g, prof.maxCrowd > pk.crowd ? '' : prof.maxCrowd < 8 ? `Win on Crowd ${prof.maxCrowd} to unlock the next` : '', L.W / 2, c.y + c.h - 14, { size: 7, align: 'center', colour: PALETTE.dim, outline: false });
  arrows('crowd', c.y + 6);
  drawButton(g, L.PICKER_BACK, 'BACK', true, '#5A4C80');
  hits.push({ id: 'nr:back', rect: L.PICKER_BACK });
  drawButton(g, L.PICKER_START, open ? 'START' : 'LOCKED', open, '#C2384F');
  hits.push({ id: 'nr:start', rect: L.PICKER_START });
}

function bounce(game, kind, index) {
  const p = game.anim?.pops.find((p) => p.step.source.kind === kind && p.step.source.index === index && p.age < 160);
  return p ? -3 : 0;
}

function drawMascots(g, game, hits) {
  const run = game.run;
  const n = R.mascotSlots(run) + run.mascots.filter((m) => m.edition === 'seasonPass').length;
  const drag = game.drag;
  for (let i = 0; i < Math.max(n, run.mascots.length); i++) {
    const x = L.mascotX(i, Math.max(n, run.mascots.length));
    const m = run.mascots[i];
    if (!m) {
      g.strokeStyle = '#4A3C78';
      g.strokeRect(x + 0.5, L.MASCOT_Y + 0.5, L.TILE - 1, L.TILE - 1);
      continue;
    }
    if (drag?.from === i && drag.moved) continue;
    const disabled = run.phase === 'day' && run.day?.boss?.disableLeftMascot && i === 0;
    g.globalAlpha = disabled ? 0.4 : 1;
    drawMascotTile(g, m, x, L.MASCOT_Y + bounce(game, 'mascot', i), { selected: game.focus?.type === 'mascot' && game.focus.index === i });
    g.globalAlpha = 1;
    hits.push({ id: `mascot:${i}`, rect: { x, y: L.MASCOT_Y, w: L.TILE, h: L.TILE }, mascot: i });
  }
  if (drag?.moved) drawMascotTile(g, run.mascots[drag.from], Math.round(drag.x - L.TILE / 2), L.MASCOT_Y - 2, { selected: true });
}

function drawConsumables(g, game, hits) {
  const run = game.run;
  for (let i = 0; i < ECONOMY.consumableSlots; i++) {
    const x = L.CONSUMABLES.xs[i];
    const id = run.consumables[i];
    const r = { x, y: L.CONSUMABLES.y, w: L.CONSUMABLES.w, h: L.CONSUMABLES.h };
    if (!id) {
      g.strokeStyle = '#4A3C78';
      g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      continue;
    }
    const c = CONSUMABLE_BY_ID[id];
    const sel = game.focus?.type === 'consumable' && game.focus.index === i;
    box(g, r.x, r.y, r.w, r.h, KIND_COLOUR[c.kind], sel ? PALETTE.light : PALETTE.ink);
    g.drawImage(sprite(ICON[c.kind]), r.x + 1, r.y);
    text(g, c.name.slice(0, 16), r.x + 19, r.y + 4, { size: 7 });
    hits.push({ id: `consumable:${i}`, rect: r });
  }
}

function drawPanel(g, game, hits) {
  if (!game.focus) return;
  const d = describeFocus(game);
  // In the shop, sit below the shelf so the item stays visible.
  const dy = game.run.phase === 'shop' ? 42 : 0;
  const p = { ...L.PANEL, y: L.PANEL.y + dy };
  box(g, p.x, p.y, p.w, p.h, '#1D1540', PALETTE.gold);
  hits.push({ id: 'panel', rect: p });
  if (d.subtitle) text(g, d.subtitle, p.x + p.w - 8, p.y + 6, { size: 7, align: 'right', colour: d.subColour ?? PALETTE.dim });
  const room = p.w - 16 - (d.subtitle ? textWidth(d.subtitle) + 6 : 0);
  const big = textWidth(d.title, 2) <= room;
  text(g, d.title, p.x + 8, p.y + 6, { size: big ? 10 : 8, colour: PALETTE.gold });
  let y = p.y + (big ? 30 : 20);
  for (const line of d.lines) {
    for (const l of wrap(line, 38)) {
      if (y > p.y + p.h - 46) break;
      text(g, l, p.x + 8, y, { size: 8 });
      y += 11;
    }
  }
  const actions = focusActions(game);
  actions.forEach((a, i) => {
    const base = actions.length === 1 ? { ...L.PANEL_BUTTONS[0], x: 83 } : L.PANEL_BUTTONS[i];
    const r = { ...base, y: base.y + dy };
    drawButton(g, r, a.label + (a.id === 'buy' && d.price != null ? ` ${d.price}T` : ''), a.enabled, a.id === 'discard' ? '#5A4C80' : '#C2384F');
    hits.push({ id: `panel:${a.id}`, rect: r });
  });
}

function drawFlash(g, game) {
  if (!game.flash) return;
  g.globalAlpha = Math.max(0, 1 - game.flash.age / 1500);
  const lines = wrap(game.flash.text, 34);
  box(g, 20, 272, 230, 8 + lines.length * 11, '#120E1F', PALETTE.gold);
  lines.forEach((l, i) => text(g, l, L.W / 2, 276 + i * 11, { size: 8, align: 'center', colour: PALETTE.gold }));
  g.globalAlpha = 1;
}

// ---------- the day ----------

function drawBar(g, game) {
  const d = game.run.day;
  const att = shownAttendance(game);
  const { x, y, w, h } = L.BAR;
  box(g, x, y, w, h, '#241A4A');
  g.fillStyle = att >= d.target ? PALETTE.gold : PALETTE.guests;
  g.fillRect(x + 1, y + 1, Math.round((w - 2) * Math.min(1, att / d.target)), h - 2);
  text(g, `${fmt(att)} / ${fmt(d.target)}`, x + w / 2, y + 2, { size: 8, align: 'center' });
}

function drawCounters(g, game) {
  const a = game.anim;
  const shown = a ? a.shown : null;
  const combo = a ? COMBO_BY_ID[a.result.combo] : null;
  const lvl = combo ? game.run.comboLevels[combo.id] ?? 1 : 1;
  const label = combo ? `${combo.name.toUpperCase()}${lvl > 1 ? ` LV${lvl}` : ''}` : 'PICK UP TO 5 RIDES';
  text(g, label, L.W / 2, L.COMBO_Y - 2, { size: 8, align: 'center', colour: combo ? PALETTE.gold : PALETTE.dim });
  const { y, h, w, guestsX, thrillX } = L.COUNTER;
  const still = game.settings?.reducedMotion;
  // The counter that just changed jumps and jitters for 150 ms.
  const jolt = (which) => {
    const b = game.bump;
    if (!a || !b || b.which !== which || still) return [0, 0];
    const age = (game.clock ?? 0) - b.at;
    return age < 150 ? [Math.round(Math.sin(age / 12) * 2), age < 60 ? -2 : 0] : [0, 0];
  };
  // On fire: once this Showtime alone would reach the target, the counters burn.
  const d = game.run.day;
  const need = d ? d.target - (a ? a.before : d.attendance) : Infinity;
  const burning = a && shown && (shown.guests * shown.thrill >= need || (a.phase === 'total' && a.result.onFire));
  for (const [which, x, colour] of [
    ['guests', guestsX, PALETTE.guests],
    ['thrill', thrillX, PALETTE.thrill],
  ]) {
    const [jx, jy] = jolt(which);
    if (burning) drawFlames(g, x + jx, y + jy, w, game.clock ?? 0, still);
    box(g, x + jx, y + jy, w, h, colour);
    text(g, shown ? fmt(shown[which]) : '0', x + jx + w / 2, y + jy + 7, { size: 16, align: 'center', maxWidth: w - 4 });
  }
  text(g, '×', L.W / 2, y + 7, { size: 16, align: 'center' });
}

/** Pixel flames licking up from the top edge of a counter. */
function drawFlames(g, x, y, w, clock, still) {
  const t = still ? 0 : Math.floor(clock / 70);
  for (let i = 2; i < w - 2; i += 3) {
    const h = 3 + ((i * 7 + t * 13 + ((i * t) % 5)) % 7);
    g.fillStyle = '#E2473F';
    g.fillRect(x + i, y - h, 3, h);
    g.fillStyle = '#FF8A3D';
    g.fillRect(x + i + 1, y - h + 2, 1, Math.max(0, h - 2));
    if (h > 6) {
      g.fillStyle = PALETTE.gold;
      g.fillRect(x + i + 1, y - 3, 1, 3);
    }
  }
}

function drawBossBanner(g, game) {
  const d = game.run.day;
  if (!d.boss) return;
  let rule = d.boss.text;
  if (d.boss.weatherBlocked) rule = 'Rain Poncho keeps the weather off';
  else if (d.stormLand) rule = `${LAND_NAME[d.stormLand]} isn't scoring this Showtime`;
  text(g, `${d.boss.name.toUpperCase()}: ${rule}`.slice(0, 43), L.W / 2, L.BOSS_Y, { size: 7, align: 'center', colour: PALETTE.thrill });
}

function popText(step) {
  if (step.op === 'guests') return [`+${fmt(step.amount)}`, PALETTE.guests];
  if (step.op === 'thrill') return [`+${fmt(step.amount)}`, PALETTE.thrill];
  if (step.op === 'xThrill') return [`×${fmt(step.amount)}`, PALETTE.thrill];
  if (step.op === 'tickets') return [`+${step.amount}T`, PALETTE.gold];
  if (step.op === 'retrigger') return ['AGAIN!', PALETTE.light];
  if (step.op === 'debuffed') return ['CLOSED', '#8A8696'];
  if (step.op === 'halved') return ['HALF! (CRITIC)', PALETTE.thrill];
  if (step.op === 'blocked') return ['0 (TOUR BUS)', PALETTE.thrill];
  return null;
}

function drawPlayArea(g, game, time) {
  const a = game.anim;
  if (!a) return;
  const n = a.played.length;
  // Each card flies in an arc from its queue slot, one after another.
  const slots = a.fly < FLY_MS && game.run.day ? queueSlots(game) : [];
  a.played.forEach((card, i) => {
    const scoring = a.result.scoring.includes(i);
    let x = L.playedX(i, n);
    let y = L.PLAYED_Y + bounce(game, 'card', i);
    const from = slots.find((s) => s.queueIndex === a.order?.[i]);
    if (from) {
      const k = Math.max(0, Math.min(1, (a.fly - i * 30) / (FLY_MS - (n - 1) * 30)));
      const e = 1 - (1 - k) * (1 - k);
      x = from.x + (x - from.x) * e;
      y = from.y + (y - from.y) * e - Math.sin(Math.PI * k) * 28;
    }
    drawCard(g, { ...card, faceDown: false }, x, y, { dim: a.fly >= FLY_MS && !scoring });
  });
  const run = game.run;
  for (const p of a.pops) {
    const pt = popText(p.step);
    if (!pt) continue;
    const src = p.step.source;
    let x;
    let y;
    if (src.kind === 'card') [x, y] = [L.playedX(src.index, n) + L.CARD_W / 2, L.PLAYED_Y - 12];
    else if (src.kind === 'mascot') {
      const slots = Math.max(R.mascotSlots(run), run.mascots.length);
      [x, y] = [L.mascotX(src.index, slots) + L.TILE / 2, L.MASCOT_Y + L.TILE + 2];
    } else if (src.kind === 'boss') [x, y] = [L.W / 2, L.TOTAL_Y - 14];
    else continue;
    y -= Math.floor(p.age / 50);
    g.globalAlpha = Math.max(0, 1 - p.age / 700);
    text(g, pt[0], x, y, { size: 10, colour: pt[1], align: 'center' });
    g.globalAlpha = 1;
  }
  if (a.phase === 'total') {
    const fire = a.result.onFire;
    const shake = fire ? Math.round(Math.sin(time / 20) * 2) : 0;
    text(g, `+${fmt(a.result.total)}`, L.W / 2 + shake, L.TOTAL_Y, { size: 20, maxWidth: L.W - 8, align: 'center', colour: fire ? '#FF8A3D' : PALETTE.light });
    if (fire) text(g, 'ON FIRE!', L.W / 2, L.TOTAL_Y + 24, { size: 8, align: 'center', colour: PALETTE.gold });
  }
}

/** Queue slot rectangles in display order: [{ queueIndex, x, y }]. */
export function queueSlots(game) {
  const queue = game.run.day.queue;
  const order = displayOrder(queue);
  return order.map((qi, slot) => ({
    queueIndex: qi,
    x: L.queueX(slot, order.length),
    y: L.QUEUE_Y - (game.selected.includes(qi) ? L.QUEUE_LIFT : 0),
  }));
}

function drawDay(g, game, time, hits) {
  const d = game.run.day;
  drawBar(g, game);
  drawCounters(g, game);
  drawBossBanner(g, game);
  drawPlayArea(g, game, time);
  if (!game.anim) {
    const still = game.settings?.reducedMotion;
    const clock = game.clock ?? 0;
    queueSlots(game).forEach((s, slot) => {
      // A gentle idle bob, each card out of step with its neighbours.
      const bob = still ? 0 : Math.round(Math.sin(clock / 500 + slot * 0.9) * 1);
      const sq = game.squash?.index === s.queueIndex && !still ? Math.max(0, 1 - (clock - game.squash.at) / 140) : 0;
      drawCard(g, d.queue[s.queueIndex], s.x, s.y + bob, { selected: game.selected.includes(s.queueIndex), squash: sq });
      hits.push({ id: `card:${s.queueIndex}`, rect: { x: s.x, y: s.y, w: L.CARD_W, h: L.CARD_H } });
    });
    text(g, `DECK ${d.drawPile.length}`, 12, L.INFO_Y, { size: 7, colour: PALETTE.dim, outline: false });
    text(g, `SHOWTIMES ${d.showtimesLeft} · CLOSURES ${d.closuresLeft}`, L.W - 12, L.INFO_Y, { size: 7, colour: PALETTE.dim, outline: false, align: 'right' });
  }
  drawButton(g, L.BUTTONS.close, `CLOSE (${d.closuresLeft})`, canClose(game), '#2B7F8E');
  drawButton(g, L.BUTTONS.play, `PLAY (${d.showtimesLeft})`, canPlay(game), '#C2384F');
  hits.push({ id: 'close', rect: L.BUTTONS.close }, { id: 'play', rect: L.BUTTONS.play });
}

// ---------- week preview ----------

function drawSelect(g, game, hits) {
  const run = game.run;
  text(g, `WEEK ${run.week}`, L.W / 2, L.COMBO_Y, { size: 10, align: 'center', colour: PALETTE.gold });
  for (let i = 0; i < 3; i++) {
    const r = L.DAY_BOX(i);
    const current = i === run.dayIndex;
    const done = i < run.dayIndex;
    g.globalAlpha = current ? 1 : 0.55;
    box(g, r.x, r.y, r.w, r.h, current ? '#2E2263' : PALETTE.panel, current ? PALETTE.gold : PALETTE.ink);
    const boss = i === 2 ? run.weekPlan.boss : null;
    const target = Math.round(WEEKS[run.week - 1].weekday * DAY_KINDS[i].targetScale * (boss?.targetScale ?? 1));
    text(g, i === 2 ? boss.name.toUpperCase() : DAY_KINDS[i].name.toUpperCase(), r.x + 8, r.y + 6, { size: 9, colour: i === 2 ? PALETTE.thrill : PALETTE.light });
    text(g, `TARGET ${fmt(target)}`, r.x + r.w - 8, r.y + 6, { size: 8, align: 'right' });
    text(g, i === 2 ? boss.text : `Pays ${WEEKS[run.week - 1].pay[i]} Tickets`, r.x + 8, r.y + 20, { size: 7, colour: PALETTE.dim });
    if (i === 2) text(g, `Pays ${WEEKS[run.week - 1].pay[i]} Tickets · can't be skipped`, r.x + 8, r.y + 31, { size: 7, colour: PALETTE.dim });
    else text(g, `Skip for: ${TAG_BY_ID[run.weekPlan.tags[i]].name}`, r.x + 8, r.y + 31, { size: 7, colour: PALETTE.gold });
    if (done) text(g, 'DONE', r.x + r.w - 8, r.y + 52, { size: 10, align: 'right', colour: PALETTE.dim });
    g.globalAlpha = 1;
    if (current) {
      const b = L.DAY_BUTTONS(i);
      drawButton(g, b.play, 'PLAY', true, '#C2384F');
      hits.push({ id: 'startDay', rect: b.play });
      if (i < 2) {
        drawButton(g, b.skip, 'SKIP', true, '#5A4C80');
        hits.push({ id: 'skipDay', rect: b.skip });
      }
    }
  }
  if (run.weekPlan.voucher) text(g, `This week's Park Upgrade: ${VOUCHER_BY_ID[run.weekPlan.voucher].name}`, L.W / 2, 368, { size: 7, align: 'center', colour: PALETTE.dim });
  text(g, `${PARK_BY_ID[run.park ?? 'classic'].name} · Crowd ${run.crowd ?? 1} · Deck ${run.deck.length} rides`, L.W / 2, 380, { size: 7, align: 'center', colour: PALETTE.dim, outline: false });
}

// ---------- payout ----------

function drawPayout(g, game, hits) {
  const run = game.run;
  text(g, 'PARK FULL!', L.W / 2, 112, { size: 20, align: 'center', colour: PALETTE.gold });
  const d = run.day;
  text(g, `${fmt(d.attendance)} / ${fmt(d.target)} guests`, L.W / 2, 140, { size: 9, align: 'center' });
  box(g, 24, 164, 222, 20 + run.payout.lines.length * 14, PALETTE.panel);
  run.payout.lines.forEach((l, i) => {
    text(g, l.label, 32, 172 + i * 14, { size: 8, colour: l.already ? PALETTE.dim : PALETTE.light });
    text(g, `${l.tickets >= 0 ? '+' : ''}${l.tickets}`, 238, 172 + i * 14, { size: 8, align: 'right', colour: PALETTE.gold });
  });
  drawButton(g, L.WIDE_BUTTON, `COLLECT ${run.payout.total} TICKETS`, true, '#C2384F');
  hits.push({ id: 'collect', rect: L.WIDE_BUTTON });
}

// ---------- Gift Shop ----------

function drawShop(g, game, hits) {
  const run = game.run;
  text(g, 'GIFT SHOP', L.W / 2, L.COMBO_Y, { size: 10, align: 'center', colour: PALETTE.gold });
  const shelf = run.shop.shelf;
  shelf.forEach((item, i) => {
    const x = L.rowX(i, shelf.length, L.SHELF_ITEM.w);
    if (item.sold) {
      g.strokeStyle = '#4A3C78';
      g.strokeRect(x + 0.5, L.SHELF_Y + 0.5, L.SHELF_ITEM.w - 1, L.SHELF_ITEM.h - 1);
      text(g, 'SOLD', x + L.SHELF_ITEM.w / 2, L.SHELF_Y + 30, { size: 8, align: 'center', colour: PALETTE.dim });
      return;
    }
    const title = item.mascot ? MASCOT_BY_ID[item.mascot.id].name : CONSUMABLE_BY_ID[item.id].name;
    drawItemTile(g, x, L.SHELF_Y, L.SHELF_ITEM.w, L.SHELF_ITEM.h, item.kind, title, item.price, item.mascot?.id);
    if (item.mascot) {
      g.fillStyle = RARITY_COLOUR[MASCOT_BY_ID[item.mascot.id].rarity];
      g.fillRect(x + 2, L.SHELF_Y + 2, L.SHELF_ITEM.w - 4, 2);
    }
    hits.push({ id: `shelf:${i}`, rect: { x, y: L.SHELF_Y, w: L.SHELF_ITEM.w, h: L.SHELF_ITEM.h } });
  });

  const lowerY = L.SHOP_LOWER_Y;
  text(g, 'SOUVENIR PACKS', 12, lowerY - 12, { size: 7, colour: PALETTE.dim, outline: false });
  text(g, 'PARK UPGRADE', L.W - 12, lowerY - 12, { size: 7, colour: PALETTE.dim, outline: false, align: 'right' });
  run.shop.packs.forEach((p, i) => {
    const x = 12 + i * 64;
    if (p.sold) {
      g.strokeStyle = '#4A3C78';
      g.strokeRect(x + 0.5, lowerY + 0.5, L.SHELF_ITEM.w - 1, L.SHELF_ITEM.h - 1);
      return;
    }
    const pack = PACK_BY_ID[p.pack];
    drawItemTile(g, x, lowerY, L.SHELF_ITEM.w, L.SHELF_ITEM.h, 'pack', pack.name, R.priceOf(run, pack.price));
    hits.push({ id: `pack:${i}`, rect: { x, y: lowerY, w: L.SHELF_ITEM.w, h: L.SHELF_ITEM.h } });
  });
  const vx = L.W - 12 - L.SHELF_ITEM.w;
  if (run.shop.voucher) {
    const v = VOUCHER_BY_ID[run.shop.voucher];
    drawItemTile(g, vx, lowerY, L.SHELF_ITEM.w, L.SHELF_ITEM.h, 'voucher', v.name, R.priceOf(run, v.price));
    hits.push({ id: 'voucher', rect: { x: vx, y: lowerY, w: L.SHELF_ITEM.w, h: L.SHELF_ITEM.h } });
  } else {
    g.strokeStyle = '#4A3C78';
    g.strokeRect(vx + 0.5, lowerY + 0.5, L.SHELF_ITEM.w - 1, L.SHELF_ITEM.h - 1);
  }
  const cost = R.rerollCost(run);
  drawButton(g, L.SHOP_BUTTONS.reroll, `REROLL ${cost}T`, run.tickets >= cost, '#2B7F8E');
  drawButton(g, L.SHOP_BUTTONS.leave, 'NEXT DAY', true, '#C2384F');
  hits.push({ id: 'reroll', rect: L.SHOP_BUTTONS.reroll }, { id: 'leave', rect: L.SHOP_BUTTONS.leave });
}

// ---------- packs ----------

function drawPack(g, game, hits) {
  const run = game.run;
  const pack = PACK_BY_ID[run.pack.pack];
  text(g, pack.name.toUpperCase(), L.W / 2, L.COMBO_Y, { size: 10, align: 'center', colour: PALETTE.gold });
  text(g, pack.text, L.W / 2, L.COMBO_Y + 14, { size: 7, align: 'center', colour: PALETTE.dim });
  const ch = run.pack.choices;
  ch.forEach((c, i) => {
    const sel = game.focus?.type === 'choice' && game.focus.index === i;
    if (c.card) {
      const x = L.rowX(i, ch.length, L.CARD_W, 12);
      drawCard(g, c.card, x, L.CHOICE_Y - (sel ? L.QUEUE_LIFT : 0), { selected: sel });
      hits.push({ id: `choice:${i}`, rect: { x, y: L.CHOICE_Y - (sel ? L.QUEUE_LIFT : 0), w: L.CARD_W, h: L.CARD_H } });
    } else {
      const x = L.rowX(i, ch.length, L.SHELF_ITEM.w, 10);
      const kind = c.mascot ? 'mascot' : CONSUMABLE_BY_ID[c.id].kind;
      drawItemTile(g, x, L.CHOICE_Y, L.SHELF_ITEM.w, L.SHELF_ITEM.h, kind, c.mascot ? MASCOT_BY_ID[c.mascot.id].name : CONSUMABLE_BY_ID[c.id].name, null, c.mascot?.id);
      if (sel) {
        g.strokeStyle = PALETTE.light;
        g.strokeRect(x - 0.5, L.CHOICE_Y - 0.5, L.SHELF_ITEM.w + 1, L.SHELF_ITEM.h + 1);
      }
      hits.push({ id: `choice:${i}`, rect: { x, y: L.CHOICE_Y, w: L.SHELF_ITEM.w, h: L.SHELF_ITEM.h } });
    }
  });
  drawButton(g, L.WIDE_BUTTON, 'SKIP PACK', true, '#5A4C80');
  hits.push({ id: 'skipPack', rect: L.WIDE_BUTTON });
}

// ---------- run end ----------

function drawEnd(g, game, hits, time) {
  const run = game.run;
  const won = run.phase === 'won';
  g.fillStyle = 'rgba(18, 14, 31, 0.8)';
  g.fillRect(0, 0, L.W, L.H);
  text(g, won ? 'SEASON COMPLETE!' : 'GATES CLOSED', L.W / 2, 60, { size: 18, maxWidth: L.W - 8, align: 'center', colour: won ? PALETTE.gold : PALETTE.thrill });
  const d = run.day;
  const lines = [
    won ? 'You ran the park for a whole season.' : `Week ${run.week}, ${DAY_KINDS[run.dayIndex].name}: ${fmt(d?.attendance ?? 0)} / ${fmt(d?.target ?? 0)}`,
    `${PARK_BY_ID[run.park ?? 'classic'].name} · Crowd Level ${run.crowd ?? 1}`,
    `Days won: ${run.stats.daysWon} · Best Showtime: ${fmt(run.stats.bestHand)}`,
    `Seed: ${run.seed}`,
  ];
  lines.forEach((l, i) => text(g, l, L.W / 2, 92 + i * 13, { size: 8, align: 'center', maxWidth: L.W - 8 }));
  (game.unlocked ?? []).forEach((u, i) => {
    const label = u.kind === 'park' ? `NEW PARK: ${u.name.toUpperCase()}` : `CROWD LEVEL ${u.level} UNLOCKED`;
    text(g, label, L.W / 2, 150 + i * 16, { size: 10, align: 'center', colour: PALETTE.gold, maxWidth: L.W - 16 });
  });
  // Your park.
  // A night sky behind it, so the day underneath doesn't show through.
  const top = L.END_SKYLINE_Y - 120;
  ['#0B0820', '#120E33', '#1B1540'].forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(0, top + i * 40, L.W, 40);
  });
  g.fillStyle = '#1A1238';
  g.fillRect(0, L.END_SKYLINE_Y, L.W, 14);
  text(g, 'YOUR PARK', L.W / 2, top + 6, { size: 7, align: 'center', colour: PALETTE.dim });
  drawSkyline(g, run, time, { baseY: L.END_SKYLINE_Y, still: game.settings?.reducedMotion });
  drawButton(g, L.SHARE_BUTTON, 'SHARE', true, '#2B7F8E');
  hits.push({ id: 'share', rect: L.SHARE_BUTTON });
  drawButton(g, L.WIDE_BUTTON, 'NEW RUN', true, '#C2384F');
  hits.push({ id: 'newRun', rect: L.WIDE_BUTTON });
}

// ---------- frame ----------

export function render(g, game, time, { background = true } = {}) {
  const hits = [];
  g.imageSmoothingEnabled = false;
  const ph = game.run.phase;
  if (background) drawBackground(g, game, time);
  // The park skyline along the bottom edge, behind everything.
  if (ph !== 'won' && ph !== 'lost') drawSkyline(g, game.run, time, { baseY: L.H, still: game.settings?.reducedMotion, alpha: 0.9 });
  // Screen shake (capped at 4 px in game.js), off with reduced motion.
  const sh = game.settings?.reducedMotion ? 0 : Math.round(game.shake ?? 0);
  g.save();
  if (sh) g.translate(Math.round(Math.sin(time / 17) * sh), Math.round(Math.cos(time / 23) * sh));
  drawHeader(g, game);
  drawMascots(g, game, hits);
  drawConsumables(g, game, hits);
  if (ph === 'day' || ph === 'lost' || (game.anim && ph !== 'won')) drawDay(g, game, time, hits);
  else if (ph === 'select') drawSelect(g, game, hits);
  else if (ph === 'payout') drawPayout(g, game, hits);
  else if (ph === 'shop') drawShop(g, game, hits);
  else if (ph === 'pack') drawPack(g, game, hits);
  if ((ph === 'won' || ph === 'lost') && !game.anim) {
    hits.length = 0;
    drawEnd(g, game, hits, time);
  }
  g.restore();
  drawPanel(g, game, hits);
  drawFlash(g, game);
  hits.push({ id: 'settings', rect: L.GEAR });
  if (game.mapOpen && game.profile) {
    hits.length = 0;
    drawMap(g, game, hits);
    return hits;
  }
  if (game.picker && game.profile) {
    hits.length = 0;
    drawPicker(g, game, hits);
  }
  if (game.settingsOpen && game.settings) {
    hits.length = 0;
    drawSettings(g, game, hits);
  }
  return hits;
}
