// Draws the game onto the 270 × 480 internal canvas. Milestone 2 placeholders: flat
// boxes in the doc's palette, canvas text, no sprites. The pixel art, CRT shader and
// animated background replace this in Milestone 4.

import { LANDS, RANK_BY_NUMBER, ENHANCEMENTS, EDITIONS } from '../../data/rides.js';
import { MASCOT_BY_ID } from '../../data/mascots.js';
import { COMBO_BY_ID } from '../../data/combos.js';
import { DAY_KINDS } from '../../data/weeks.js';
import * as L from './layout.js';
import { displayOrder, canPlay, canClose, shownAttendance } from './game.js';

export const PALETTE = {
  skyTop: '#1B1540',
  skyBottom: '#3A2463',
  guests: '#4C8DF6',
  thrill: '#FF4F8B',
  card: '#F4E9D2',
  ink: '#120E1F',
  light: '#FFF6E6',
  gold: '#F2B33D',
  dim: '#5A4C80',
};
const LAND_COLOUR = Object.fromEntries(LANDS.map((l) => [l.id, l.colour]));
const LAND_LETTER = { thrill: 'T', splash: 'S', story: 'B', midnight: 'M' };

const FONT = (px) => `bold ${px}px ui-monospace, Menlo, Consolas, monospace`;

function text(g, str, x, y, { size = 8, colour = PALETTE.light, align = 'left', outline = true } = {}) {
  g.font = FONT(size);
  g.textAlign = align;
  g.textBaseline = 'top';
  if (outline) {
    g.lineWidth = 2;
    g.strokeStyle = PALETTE.ink;
    g.strokeText(str, x, y);
  }
  g.fillStyle = colour;
  g.fillText(str, x, y);
}

function box(g, x, y, w, h, fill, stroke = PALETTE.ink) {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  g.strokeStyle = stroke;
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

export const fmt = (n) => (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(1));

export function drawCard(g, card, x, y, { selected = false, dim = false } = {}) {
  const r = RANK_BY_NUMBER[card.rank];
  const concrete = card.enhancement === 'concrete';
  const colour = concrete ? '#8A8696' : LAND_COLOUR[card.land];
  g.globalAlpha = dim ? 0.45 : 1;
  box(g, x, y, L.CARD_W, L.CARD_H, PALETTE.card);
  g.fillStyle = colour;
  g.fillRect(x + 2, y + 2, L.CARD_W - 4, 3);
  if (r.headliner && !concrete) {
    g.strokeStyle = PALETTE.gold;
    g.strokeRect(x + 2.5, y + 2.5, L.CARD_W - 5, L.CARD_H - 5);
  }
  // Art window placeholder: a land-coloured panel with the land letter.
  g.fillStyle = colour;
  g.fillRect(x + 5, y + 16, 36, 30);
  if (!concrete) {
    text(g, r.short ?? r.label, x + 4, y + 6, { size: 9, colour: PALETTE.ink, outline: false });
    text(g, LAND_LETTER[card.land], x + L.CARD_W - 4, y + 6, { size: 8, colour, align: 'right', outline: false });
    text(g, r.headliner ? r.label.slice(0, 6) : '', x + 23, y + 26, { size: 7, align: 'center' });
  } else {
    text(g, 'CONC', x + 23, y + 26, { size: 7, align: 'center' });
  }
  const tags = [card.enhancement && ENHANCEMENTS[card.enhancement].name, card.edition && EDITIONS[card.edition].name].filter(Boolean);
  if (tags.length) text(g, tags.join(' ').slice(0, 8), x + 23, y + 38, { size: 6, align: 'center' });
  // Guests plate.
  g.fillStyle = PALETTE.guests;
  g.fillRect(x + 8, y + 49, 30, 11);
  text(g, concrete ? '+50' : `+${r.guests}`, x + 23, y + 50, { size: 8, align: 'center' });
  if (card.stamp) {
    g.fillStyle = { red: '#E2473F', gold: PALETTE.gold, blue: '#4C8DF6', purple: '#8E4BD1' }[card.stamp];
    g.fillRect(x + L.CARD_W - 9, y + L.CARD_H - 9, 6, 6);
  }
  if (selected) {
    g.strokeStyle = PALETTE.light;
    g.lineWidth = 2;
    g.strokeRect(x - 1, y - 1, L.CARD_W + 2, L.CARD_H + 2);
  }
  g.globalAlpha = 1;
}

function drawBackground(g, game, time) {
  const grad = g.createLinearGradient(0, 0, 0, L.H);
  const last = game.day.showtimesLeft === 1 && game.day.status === 'playing';
  grad.addColorStop(0, last ? '#3A1030' : PALETTE.skyTop);
  grad.addColorStop(1, last ? '#5A1838' : PALETTE.skyBottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, L.W, L.H);
  // Drifting bulb dots (stand-in for the shader background).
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
  const kind = DAY_KINDS[game.dayIndex].name.toUpperCase();
  text(g, `WEEK ${game.week} · ${kind}`, 12, L.HEADER_Y, { size: 8 });
  text(g, `DAY ${game.dayNumber}`, L.W - 12, L.HEADER_Y, { size: 8, align: 'right', colour: PALETTE.gold });
  const att = shownAttendance(game);
  const { x, y, w, h } = L.BAR;
  box(g, x, y, w, h, '#241A4A');
  g.fillStyle = att >= game.day.target ? PALETTE.gold : PALETTE.guests;
  g.fillRect(x + 1, y + 1, Math.round((w - 2) * Math.min(1, att / game.day.target)), h - 2);
  text(g, `${fmt(att)} / ${fmt(game.day.target)}`, x + w / 2, y + 2, { size: 8, align: 'center' });
}

function bounce(game, kind, index) {
  const p = game.anim?.pops.find((p) => p.step.source.kind === kind && p.step.source.index === index && p.age < 160);
  return p ? -3 : 0;
}

function drawMascots(g, game) {
  const mascots = game.day.mascots;
  for (let i = 0; i < 5; i++) {
    const x = L.mascotX(i);
    const m = mascots[i];
    const y = L.MASCOT_Y + (m ? bounce(game, 'mascot', i) : 0);
    if (!m) {
      g.strokeStyle = PALETTE.dim;
      g.strokeRect(x + 0.5, y + 0.5, L.TILE - 1, L.TILE - 1);
      continue;
    }
    box(g, x, y, L.TILE, L.TILE, PALETTE.card);
    const name = MASCOT_BY_ID[m.id].name.split(' ');
    name.slice(0, 2).forEach((w, k) => text(g, w.slice(0, 7), x + L.TILE / 2, y + 8 + k * 10, { size: 7, colour: PALETTE.ink, align: 'center', outline: false }));
  }
}

function drawCounters(g, game) {
  const a = game.anim;
  const shown = a ? a.shown : null;
  const combo = a ? COMBO_BY_ID[a.result.combo] : null;
  text(g, combo ? combo.name.toUpperCase() : 'PICK UP TO 5 RIDES', L.W / 2, L.COMBO_Y - 4, { size: 8, align: 'center', colour: combo ? PALETTE.gold : PALETTE.dim });
  const { y, h, w, guestsX, thrillX } = L.COUNTER;
  box(g, guestsX, y, w, h, PALETTE.guests);
  box(g, thrillX, y, w, h, PALETTE.thrill);
  text(g, shown ? fmt(shown.guests) : '0', guestsX + w / 2, y + 9, { size: 16, align: 'center' });
  text(g, shown ? fmt(shown.thrill) : '0', thrillX + w / 2, y + 9, { size: 16, align: 'center' });
  text(g, '×', L.W / 2, y + 9, { size: 16, align: 'center' });
  text(g, 'GUESTS', guestsX + 3, y + h + 2, { size: 6, colour: PALETTE.guests, outline: false });
  text(g, 'THRILL', thrillX + w - 3, y + h + 2, { size: 6, colour: PALETTE.thrill, align: 'right', outline: false });
}

function popText(step) {
  if (step.op === 'guests') return [`+${fmt(step.amount)}`, PALETTE.guests];
  if (step.op === 'thrill') return [`+${fmt(step.amount)}`, PALETTE.thrill];
  if (step.op === 'xThrill') return [`×${fmt(step.amount)}`, PALETTE.thrill];
  if (step.op === 'tickets') return [`+${step.amount}T`, PALETTE.gold];
  if (step.op === 'retrigger') return ['AGAIN!', PALETTE.light];
  if (step.op === 'debuffed') return ['CLOSED', '#8A8696'];
  return null;
}

function drawPlayArea(g, game, time) {
  const a = game.anim;
  if (!a) return;
  const n = a.played.length;
  a.played.forEach((card, i) => {
    const scoring = a.result.scoring.includes(i);
    drawCard(g, card, L.playedX(i, n), L.PLAYED_Y + bounce(game, 'card', i), { dim: !scoring });
  });
  for (const p of a.pops) {
    const pt = popText(p.step);
    if (!pt) continue;
    const src = p.step.source;
    let x;
    let y;
    if (src.kind === 'card') {
      x = L.playedX(src.index, n) + L.CARD_W / 2;
      y = L.PLAYED_Y - 12;
    } else if (src.kind === 'mascot') {
      x = L.mascotX(src.index) + L.TILE / 2;
      y = L.MASCOT_Y + L.TILE + 2;
    } else continue;
    y -= Math.floor(p.age / 50);
    g.globalAlpha = Math.max(0, 1 - p.age / 700);
    text(g, pt[0], x, y, { size: 10, colour: pt[1], align: 'center' });
    g.globalAlpha = 1;
  }
  if (a.phase === 'total') {
    const fire = a.result.onFire;
    const shake = fire ? Math.round(Math.sin(time / 20) * 2) : 0;
    text(g, `+${fmt(a.result.total)}`, L.W / 2 + shake, L.TOTAL_Y, { size: 20, align: 'center', colour: fire ? '#FF8A3D' : PALETTE.light });
    if (fire) text(g, 'ON FIRE!', L.W / 2, L.TOTAL_Y + 24, { size: 8, align: 'center', colour: PALETTE.gold });
  }
}

/** Queue slot rectangles in display order: [{ queueIndex, x, y }]. */
export function queueSlots(game) {
  const queue = game.day.queue;
  const order = displayOrder(queue);
  return order.map((qi, slot) => ({
    queueIndex: qi,
    x: L.queueX(slot, order.length),
    y: L.QUEUE_Y - (game.selected.includes(qi) ? L.QUEUE_LIFT : 0),
  }));
}

function drawQueue(g, game) {
  if (game.anim) return;
  for (const s of queueSlots(game)) drawCard(g, game.day.queue[s.queueIndex], s.x, s.y, { selected: game.selected.includes(s.queueIndex) });
  const d = game.day;
  text(g, `DECK ${d.drawPile.length}`, 12, L.INFO_Y, { size: 7, colour: PALETTE.dim, outline: false });
  text(g, `SHOWTIMES ${d.showtimesLeft} · CLOSURES ${d.closuresLeft}`, L.W - 12, L.INFO_Y, { size: 7, colour: PALETTE.dim, outline: false, align: 'right' });
}

function drawButton(g, r, label, enabled, colour) {
  box(g, r.x, r.y, r.w, r.h, enabled ? colour : '#2E2552');
  text(g, label, r.x + r.w / 2, r.y + 14, { size: 10, align: 'center', colour: enabled ? PALETTE.light : PALETTE.dim });
}

function drawButtons(g, game) {
  const d = game.day;
  drawButton(g, L.BUTTONS.close, `CLOSE (${d.closuresLeft})`, canClose(game), '#2B7F8E');
  drawButton(g, L.BUTTONS.play, `PLAY (${d.showtimesLeft})`, canPlay(game), '#C2384F');
}

function drawOverlay(g, game) {
  if (game.anim || game.day.status === 'playing') return;
  g.fillStyle = 'rgba(18, 14, 31, 0.82)';
  g.fillRect(0, 0, L.W, L.H);
  const won = game.day.status === 'won';
  text(g, won ? 'PARK FULL!' : 'GATES CLOSED', L.W / 2, 200, { size: 20, align: 'center', colour: won ? PALETTE.gold : PALETTE.thrill });
  text(g, `${fmt(game.day.attendance)} / ${fmt(game.day.target)} guests`, L.W / 2, 232, { size: 9, align: 'center' });
  if (won) text(g, `with ${game.day.showtimesLeft} Showtime${game.day.showtimesLeft === 1 ? '' : 's'} to spare`, L.W / 2, 248, { size: 8, align: 'center', colour: PALETTE.dim });
  drawButton(g, L.OVERLAY_BUTTON, won ? 'NEXT DAY' : 'TRY AGAIN', true, '#C2384F');
}

function drawFlash(g, game) {
  if (!game.flash) return;
  g.globalAlpha = Math.max(0, 1 - game.flash.age / 1200);
  text(g, game.flash.text, L.W / 2, L.QUEUE_Y - 30, { size: 9, align: 'center', colour: PALETTE.gold });
  g.globalAlpha = 1;
}

export function render(g, game, time) {
  g.imageSmoothingEnabled = false;
  drawBackground(g, game, time);
  drawHeader(g, game);
  drawMascots(g, game);
  drawCounters(g, game);
  drawPlayArea(g, game, time);
  drawQueue(g, game);
  drawFlash(g, game);
  drawButtons(g, game);
  drawOverlay(g, game);
}
