// Boots the game: one 270 × 480 canvas, scaled to the screen, plus pointer and keyboard
// input. URL options: ?seed=abc (same seed, same run), ?speed=4 (faster scoring
// animation), ?mascots=ticketTaker,fireworksTech (start with these, for playtesting).

import { W, H, TILE, mascotX, MASCOT_Y } from './ui/layout.js';
import * as G from './ui/game.js';
import { render, queueSlots } from './ui/render.js';
import * as R from './engine/run.js';
import { unlockAudio, setMuted, isMuted } from './audio.js';
import { loadSheet, addSheet, override, SPRITE_NAMES } from './gfx/atlas.js';
import { sprite } from './gfx/sprites.js';

const params = new URLSearchParams(location.search);
const game = G.createGame({
  seed: params.get('seed') ?? undefined,
  speed: Math.max(0.25, Number(params.get('speed')) || 1),
  mascots: (params.get('mascots') ?? '').split(',').filter(Boolean).slice(0, 5),
});

const canvas = document.getElementById('screen');
canvas.width = W;
canvas.height = H;
const g = canvas.getContext('2d');

function fit() {
  // Whole-pixel scaling keeps pixels even; on phones, where that would waste over a
  // fifth of the screen, fill it instead (the CRT pass will hide the uneven pixels).
  const s = Math.min(innerWidth / W, innerHeight / H);
  const scale = s >= 1 && Math.floor(s) >= s * 0.8 ? Math.floor(s) : s;
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}
addEventListener('resize', fit);
fit();

function toInternal(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return [((clientX - r.left) * W) / r.width, ((clientY - r.top) * H) / r.height];
}
function toClient(x, y) {
  const r = canvas.getBoundingClientRect();
  return [r.left + (x * r.width) / W, r.top + (y * r.height) / H];
}

let hits = [];
const hitAt = (x, y) => [...hits].reverse().find((h) => x >= h.rect.x && x < h.rect.x + h.rect.w && y >= h.rect.y && y < h.rect.y + h.rect.h);

/** Does what tapping target `id` means. */
function activate(id) {
  const [kind, arg] = id.split(':');
  const i = Number(arg);
  switch (kind) {
    case 'card':
      return G.toggle(game, i);
    case 'play':
      return G.play(game);
    case 'close':
      return G.close(game);
    case 'mascot':
      return G.setFocus(game, { type: 'mascot', index: i });
    case 'consumable':
      return G.setFocus(game, { type: 'consumable', index: i });
    case 'shelf':
    case 'pack':
    case 'choice':
      return G.setFocus(game, { type: kind, index: i });
    case 'voucher':
      return G.setFocus(game, { type: 'voucher', index: 0 });
    case 'panel':
      return arg && G.focusAction(game, arg);
    case 'startDay':
      return G.startDay(game);
    case 'skipDay':
      return G.skipDay(game);
    case 'collect':
      return G.collect(game);
    case 'reroll':
      return G.reroll(game);
    case 'leave':
      return G.leaveShop(game);
    case 'skipPack':
      return G.skipPack(game);
    case 'newRun':
      return G.newRun(game);
  }
}

function tap(x, y) {
  if (G.busy(game)) return G.skip(game);
  const hit = hitAt(x, y);
  if (!hit) {
    game.focus = null;
    return;
  }
  // Tapping something else closes the info panel, except cards (pick targets for a
  // Blueprint while its panel is open) and the panel itself.
  if (game.focus && !hit.id.startsWith('panel') && !hit.id.startsWith('card') && !hit.id.startsWith('play') && !hit.id.startsWith('close')) {
    const same = hit.id === `${game.focus.type}:${game.focus.index}` || (hit.id === 'voucher' && game.focus.type === 'voucher');
    if (!same) game.focus = null;
    if (same) return activate(hit.id);
  }
  activate(hit.id);
}

// Pointer: a tap, or a drag that reorders mascots.
let press = null;
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  unlockAudio();
  const [x, y] = toInternal(e.clientX, e.clientY);
  const hit = G.busy(game) ? null : hitAt(x, y);
  press = { x, y, mascot: hit?.mascot };
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!press || press.mascot == null) return;
  const [x] = toInternal(e.clientX, e.clientY);
  if (Math.abs(x - press.x) > 4) game.drag = { from: press.mascot, x, moved: true };
});
canvas.addEventListener('pointerup', (e) => {
  if (!press) return;
  const [x] = toInternal(e.clientX, e.clientY);
  if (game.drag?.moved) {
    const n = Math.max(R.mascotSlots(game.run), game.run.mascots.length);
    let to = 0;
    for (let i = 0; i < game.run.mascots.length; i++) if (x > mascotX(i, n) + TILE / 2) to = i;
    G.moveMascot(game, game.drag.from, Math.min(to, game.run.mascots.length - 1));
  } else tap(press.x, press.y);
  game.drag = null;
  press = null;
});
canvas.addEventListener('pointercancel', () => {
  game.drag = null;
  press = null;
});

addEventListener('keydown', (e) => {
  unlockAudio();
  const ph = game.run.phase;
  if (/^[1-9]$/.test(e.key) && ph === 'day' && !G.busy(game)) {
    const s = queueSlots(game)[Number(e.key) - 1];
    if (s) G.toggle(game, s.queueIndex);
  } else if (e.key === 'Enter') {
    if (G.busy(game)) G.skip(game);
    else if (ph === 'day') G.play(game);
    else if (ph === 'select') G.startDay(game);
    else if (ph === 'payout') G.collect(game);
    else if (ph === 'shop') G.leaveShop(game);
    else if (ph === 'pack') G.skipPack(game);
    else if (ph === 'won' || ph === 'lost') G.newRun(game);
  } else if (e.key === 'Backspace' || e.key === 'Delete') G.close(game);
  else if (e.key === 'Escape') game.focus = null;
  else if (e.key === 'm' || e.key === 'M') setMuted(!isMuted());
  else return;
  e.preventDefault();
});

let last = performance.now();
function frame(now) {
  G.update(game, Math.min(100, now - last));
  last = now;
  hits = render(g, game, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For tests and playtesting in the console.
window.openingDay = {
  game,
  R,
  /** Client coordinates of a tap target by id, e.g. 'card:3', 'play', 'shelf:0', 'panel:buy'. */
  client(id) {
    const h = hits.find((x) => x.id === id);
    if (!h) return null;
    return toClient(h.rect.x + Math.min(8, h.rect.w / 2), h.rect.y + h.rect.h / 2);
  },
  ids: () => hits.map((h) => h.id),
  art: { addSheet, override, sprite, names: SPRITE_NAMES },
  mascotClient: (i) => toClient(mascotX(i, Math.max(R.mascotSlots(game.run), game.run.mascots.length)) + TILE / 2, MASCOT_Y + TILE / 2),
};
document.getElementById('boot')?.remove();
// Hand-drawn sprites, if sprites/sheet.json is published next to the page.
loadSheet();
