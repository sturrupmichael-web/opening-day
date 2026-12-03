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
import { CONSUMABLE_BY_ID } from '../../data/consumables.js';
import { PACK_BY_ID, VOUCHER_BY_ID, TAG_BY_ID, ECONOMY } from '../../data/shop.js';
import * as R from '../engine/run.js';
import * as L from './layout.js';
import { displayOrder, canPlay, canClose, shownAttendance, focusActions } from './game.js';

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
const LAND_LETTER = { thrill: 'T', splash: 'S', story: 'B', midnight: 'M' };
const KIND_COLOUR = { blueprint: '#2B7F8E', plan: '#4C8DF6', fireworks: '#D9417A', mascot: PALETTE.card, pack: '#C2384F', voucher: '#B8862B' };
const RARITY_COLOUR = { common: '#8FA3BF', uncommon: '#4CB86B', rare: '#E2473F', legendary: '#B46BE8' };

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

export function drawCard(g, card, x, y, { selected = false, dim = false } = {}) {
  g.globalAlpha = dim ? 0.45 : 1;
  if (card.faceDown) {
    box(g, x, y, L.CARD_W, L.CARD_H, '#3A2463');
    g.strokeStyle = PALETTE.gold;
    g.strokeRect(x + 3.5, y + 3.5, L.CARD_W - 7, L.CARD_H - 7);
    text(g, '?', x + L.CARD_W / 2, y + 26, { size: 12, align: 'center', colour: PALETTE.gold });
  } else {
    const r = RANK_BY_NUMBER[card.rank];
    const concrete = card.enhancement === 'concrete';
    const colour = concrete ? '#8A8696' : LAND_COLOUR[card.land];
    box(g, x, y, L.CARD_W, L.CARD_H, PALETTE.card);
    g.fillStyle = colour;
    g.fillRect(x + 2, y + 2, L.CARD_W - 4, 3);
    if (r.headliner && !concrete) {
      g.strokeStyle = PALETTE.gold;
      g.strokeRect(x + 2.5, y + 2.5, L.CARD_W - 5, L.CARD_H - 5);
    }
    g.fillStyle = colour;
    g.fillRect(x + 5, y + 16, 36, 30);
    if (!concrete) {
      text(g, r.short ?? r.label, x + 4, y + 6, { size: 9, colour: PALETTE.ink, outline: false });
      text(g, LAND_LETTER[card.land], x + L.CARD_W - 4, y + 6, { size: 8, colour, align: 'right', outline: false });
      if (r.headliner) text(g, r.label.slice(0, 6), x + 23, y + 26, { size: 7, align: 'center' });
    } else text(g, 'CONC', x + 23, y + 26, { size: 7, align: 'center' });
    const tags = [card.enhancement && ENHANCEMENTS[card.enhancement].name, card.edition && EDITIONS[card.edition].name].filter(Boolean);
    if (tags.length) text(g, tags.join(' ').slice(0, 8), x + 23, y + 38, { size: 6, align: 'center' });
    g.fillStyle = PALETTE.guests;
    g.fillRect(x + 8, y + 49, 30, 11);
    text(g, concrete ? '+50' : `+${r.guests}`, x + 23, y + 50, { size: 8, align: 'center' });
    if (card.stamp) {
      g.fillStyle = { red: '#E2473F', gold: PALETTE.gold, blue: '#4C8DF6', purple: '#8E4BD1' }[card.stamp];
      g.fillRect(x + L.CARD_W - 9, y + L.CARD_H - 9, 6, 6);
    }
  }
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
  def.name
    .split(' ')
    .slice(0, 2)
    .forEach((w, k) => text(g, w.slice(0, 7), x + L.TILE / 2, y + 8 + k * 10, { size: 7, colour: PALETTE.ink, align: 'center', outline: false }));
  if (m.edition) text(g, EDITIONS[m.edition].name.slice(0, 6), x + L.TILE / 2, y + 28, { size: 5, colour: '#8E4BD1', align: 'center', outline: false });
}

function drawItemTile(g, x, y, w, h, kind, title, price) {
  box(g, x, y, w, h, KIND_COLOUR[kind]);
  wrap(title, 9)
    .slice(0, 4)
    .forEach((line, k) => text(g, line, x + w / 2, y + 8 + k * 10, { size: 7, align: 'center', colour: kind === 'mascot' ? PALETTE.ink : PALETTE.light, outline: kind !== 'mascot' }));
  if (price != null) {
    box(g, x + w / 2 - 14, y + h - 4, 28, 12, PALETTE.gold);
    text(g, `${price}T`, x + w / 2, y + h - 2, { size: 8, align: 'center', colour: PALETTE.ink, outline: false });
  }
}

function drawButton(g, r, label, enabled, colour) {
  box(g, r.x, r.y, r.w, r.h, enabled ? colour : '#2E2552');
  text(g, label, r.x + r.w / 2, r.y + Math.round(r.h / 2) - 5, { size: 10, align: 'center', colour: enabled ? PALETTE.light : PALETTE.dim });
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
  text(g, `${t} TICKETS`, L.W - 12, L.HEADER_Y, { size: 8, align: 'right', colour: PALETTE.gold });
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
    text(g, c.name.slice(0, 20), r.x + r.w / 2, r.y + 4, { size: 7, align: 'center' });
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
  text(g, d.title, p.x + 8, p.y + 6, { size: 10, colour: PALETTE.gold });
  if (d.subtitle) text(g, d.subtitle, p.x + p.w - 8, p.y + 8, { size: 7, align: 'right', colour: d.subColour ?? PALETTE.dim });
  let y = p.y + 22;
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
  box(g, guestsX, y, w, h, PALETTE.guests);
  box(g, thrillX, y, w, h, PALETTE.thrill);
  text(g, shown ? fmt(shown.guests) : '0', guestsX + w / 2, y + 7, { size: 16, align: 'center' });
  text(g, shown ? fmt(shown.thrill) : '0', thrillX + w / 2, y + 7, { size: 16, align: 'center' });
  text(g, '×', L.W / 2, y + 7, { size: 16, align: 'center' });
}

function drawBossBanner(g, game) {
  const d = game.run.day;
  if (!d.boss) return;
  let rule = d.boss.text;
  if (d.boss.weatherBlocked) rule = 'Rain Poncho keeps the weather off';
  else if (d.stormLand) rule = `${LAND_NAME[d.stormLand]} isn't scoring this Showtime`;
  text(g, `${d.boss.name.toUpperCase()}: ${rule}`.slice(0, 46), L.W / 2, L.BOSS_Y, { size: 7, align: 'center', colour: PALETTE.thrill });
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
  a.played.forEach((card, i) => {
    const scoring = a.result.scoring.includes(i);
    drawCard(g, { ...card, faceDown: false }, L.playedX(i, n), L.PLAYED_Y + bounce(game, 'card', i), { dim: !scoring });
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
    text(g, `+${fmt(a.result.total)}`, L.W / 2 + shake, L.TOTAL_Y, { size: 20, align: 'center', colour: fire ? '#FF8A3D' : PALETTE.light });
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
    for (const s of queueSlots(game)) {
      drawCard(g, d.queue[s.queueIndex], s.x, s.y, { selected: game.selected.includes(s.queueIndex) });
      hits.push({ id: `card:${s.queueIndex}`, rect: { x: s.x, y: s.y, w: L.CARD_W, h: L.CARD_H } });
    }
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
  text(g, `Deck ${run.deck.length} rides`, L.W / 2, 380, { size: 7, align: 'center', colour: PALETTE.dim, outline: false });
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
    drawItemTile(g, x, L.SHELF_Y, L.SHELF_ITEM.w, L.SHELF_ITEM.h, item.kind, title, item.price);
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
      drawItemTile(g, x, L.CHOICE_Y, L.SHELF_ITEM.w, L.SHELF_ITEM.h, kind, c.mascot ? MASCOT_BY_ID[c.mascot.id].name : CONSUMABLE_BY_ID[c.id].name, null);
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

function drawEnd(g, game, hits) {
  const run = game.run;
  const won = run.phase === 'won';
  g.fillStyle = 'rgba(18, 14, 31, 0.6)';
  g.fillRect(0, 0, L.W, L.H);
  text(g, won ? 'SEASON COMPLETE!' : 'GATES CLOSED', L.W / 2, 150, { size: 18, align: 'center', colour: won ? PALETTE.gold : PALETTE.thrill });
  const d = run.day;
  const lines = [
    won ? 'You ran the park for a whole season.' : `Week ${run.week}, ${DAY_KINDS[run.dayIndex].name}: ${fmt(d?.attendance ?? 0)} / ${fmt(d?.target ?? 0)}`,
    `Days won: ${run.stats.daysWon}`,
    `Best single Showtime: ${fmt(run.stats.bestHand)}`,
    `Seed: ${run.seed}`,
  ];
  lines.forEach((l, i) => text(g, l, L.W / 2, 186 + i * 14, { size: 8, align: 'center' }));
  drawButton(g, L.WIDE_BUTTON, 'NEW RUN', true, '#C2384F');
  hits.push({ id: 'newRun', rect: L.WIDE_BUTTON });
}

// ---------- frame ----------

export function render(g, game, time) {
  const hits = [];
  g.imageSmoothingEnabled = false;
  const ph = game.run.phase;
  drawBackground(g, game, time);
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
    drawEnd(g, game, hits);
  }
  drawPanel(g, game, hits);
  drawFlash(g, game);
  return hits;
}
