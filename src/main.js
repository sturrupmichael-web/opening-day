// Boots the game: one 270 × 480 canvas, integer-scaled to the screen, plus pointer and
// keyboard input. URL options: ?seed=abc (same seed, same deck), ?speed=4 (faster
// scoring animation), ?mascots=ticketTaker,twinSpinners (or ?mascots= for none).

import { W, H, BUTTONS, OVERLAY_BUTTON, CARD_W, CARD_H, inRect } from './ui/layout.js';
import { createGame, toggle, play, close, update, skip, nextDay, busy } from './ui/game.js';
import { render, queueSlots } from './ui/render.js';
import { unlockAudio, setMuted, isMuted } from './audio.js';
import { MASCOT_BY_ID } from '../data/mascots.js';

const params = new URLSearchParams(location.search);
const mascotParam = params.get('mascots');
const game = createGame({
  seed: params.get('seed') ?? undefined,
  speed: Math.max(0.25, Number(params.get('speed')) || 1),
  mascots: mascotParam === null ? undefined : mascotParam.split(',').filter((id) => MASCOT_BY_ID[id]).slice(0, 5),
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

/** Converts a client (CSS pixel) point to internal canvas coordinates. */
function toInternal(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return [((clientX - r.left) * W) / r.width, ((clientY - r.top) * H) / r.height];
}
/** And back: the client point at the centre of an internal rectangle (for tests). */
function toClient(x, y) {
  const r = canvas.getBoundingClientRect();
  return [r.left + (x * r.width) / W, r.top + (y * r.height) / H];
}

function tap(x, y) {
  if (busy(game)) return skip(game);
  if (game.day.status !== 'playing') {
    if (inRect(OVERLAY_BUTTON, x, y)) nextDay(game);
    return;
  }
  if (inRect(BUTTONS.play, x, y)) return play(game);
  if (inRect(BUTTONS.close, x, y)) return close(game);
  // Topmost card first: later slots are drawn over earlier ones.
  const hit = queueSlots(game)
    .reverse()
    .find((s) => inRect({ x: s.x, y: s.y, w: CARD_W, h: CARD_H }, x, y));
  if (hit) toggle(game, hit.queueIndex);
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  unlockAudio();
  tap(...toInternal(e.clientX, e.clientY));
});

addEventListener('keydown', (e) => {
  unlockAudio();
  const slots = queueSlots(game);
  if (/^[1-8]$/.test(e.key) && slots[Number(e.key) - 1]) toggle(game, slots[Number(e.key) - 1].queueIndex);
  else if (e.key === 'Enter') busy(game) ? skip(game) : game.day.status === 'playing' ? play(game) : nextDay(game);
  else if (e.key === 'Backspace' || e.key === 'Delete') close(game);
  else if (e.key === 'm' || e.key === 'M') setMuted(!isMuted());
  else return;
  e.preventDefault();
});

let last = performance.now();
function frame(now) {
  update(game, Math.min(100, now - last));
  last = now;
  render(g, game, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For tests and playtesting in the console.
window.openingDay = {
  game,
  cardClient(queueIndex) {
    const s = queueSlots(game).find((q) => q.queueIndex === queueIndex);
    return toClient(s.x + 8, s.y + CARD_H / 2);
  },
  buttonClient(name) {
    const r = name === 'overlay' ? OVERLAY_BUTTON : BUTTONS[name];
    return toClient(r.x + r.w / 2, r.y + r.h / 2);
  },
};
document.getElementById('boot')?.remove();
