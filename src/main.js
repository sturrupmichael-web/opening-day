// Boots the game: one 270 × 480 canvas, scaled to the screen, plus pointer and keyboard
// input. URL options: ?seed=abc (same seed, same run), ?speed=4 (faster scoring
// animation), ?mascots=ticketTaker,fireworksTech (start with these, for playtesting).

import { W, H, TILE, mascotX, MASCOT_Y } from './ui/layout.js';
import * as G from './ui/game.js';
import { render, queueSlots } from './ui/render.js';
import * as R from './engine/run.js';
import { unlockAudio, setMuted, isMuted, setVolumes, beat, music } from './audio.js';
import { loadSheet, addSheet, override, SPRITE_NAMES } from './gfx/atlas.js';
import { sprite } from './gfx/sprites.js';
import { createDisplay, barrel, unbarrel, CRT_LEVELS } from './gfx/crt.js';
import { makeCanvas } from './gfx/pixels.js';
import { loadSettings, saveSettings, change } from './settings.js';
import { loadProfile, saveProfile, discover, finishRun, saveRun, loadRun } from './profile.js';
import { PARKS } from '../data/parks.js';
import { CROWD_LEVELS } from '../data/crowd.js';
import { shareImage, shareCanvas } from './ui/skyline.js';

const params = new URLSearchParams(location.search);
const game = G.createGame({
  seed: params.get('seed') ?? undefined,
  speed: Math.max(0.25, Number(params.get('speed')) || 1),
  mascots: (params.get('mascots') ?? '').split(',').filter(Boolean).slice(0, 5),
});

game.settings = loadSettings();
game.profile = loadProfile();
// Pick up the run in progress, unless the URL asks for a particular one.
const playtest = params.has('seed') || params.has('mascots');
if (!playtest) {
  const saved = loadRun();
  if (saved) G.resume(game, saved);
}

// The game draws onto `buffer` (270 × 480, transparent where the background shows).
// The on-screen canvas shows it through the WebGL2 display pass (crt.js), which also
// draws the animated background; without WebGL2 it's copied over a plain background.
const buffer = makeCanvas(W, H);
const g = buffer.getContext('2d');
let canvas = document.getElementById('screen');
// ?nogl forces the 2D fallback (for tests).
const display = params.has('nogl') ? null : createDisplay(canvas);
if (!display) {
  // A canvas that got a WebGL context can't switch to 2D, so start from a fresh one.
  const fresh = canvas.cloneNode();
  canvas.replaceWith(fresh);
  canvas = fresh;
}
const out = display ? null : canvas.getContext('2d');
const strength = () => (display ? CRT_LEVELS[game.settings.crt] : 0);

function fit() {
  // Whole-pixel scaling keeps pixels even; on phones, where that would waste over a
  // fifth of the screen, fill it instead (the CRT pass hides the uneven pixels).
  const s = Math.min(innerWidth / W, innerHeight / H);
  const scale = s >= 1 && Math.floor(s) >= s * 0.8 ? Math.floor(s) : s;
  // Size the canvas in whole device pixels, so the browser never has to resample (and
  // soften) the finished frame on its way to the screen.
  const dpr = devicePixelRatio || 1;
  const dw = Math.round(W * scale * dpr);
  const dh = Math.round(H * scale * dpr);
  canvas.style.width = `${dw / dpr}px`;
  canvas.style.height = `${dh / dpr}px`;
  // The shader draws at device resolution (capped) so pixels, scanlines and grain stay fine.
  const cap = display ? Math.min(1, (W * 6) / dw) : W / dw;
  canvas.width = Math.round(dw * cap);
  canvas.height = Math.round(dh * cap);
}
addEventListener('resize', fit);
fit();

// Screen ↔ game coordinates, through the same barrel curve the shader draws.
function toInternal(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const [u, v] = barrel([(clientX - r.left) / r.width, (clientY - r.top) / r.height], strength());
  return [u * W, v * H];
}
function toClient(x, y) {
  const r = canvas.getBoundingClientRect();
  const [u, v] = unbarrel([x / W, y / H], strength());
  return [r.left + u * r.width, r.top + v * r.height];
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
      // With something unlocked, choose a park and Crowd Level first.
      if (game.profile.parks.length > 1 || game.profile.maxCrowd > 1) return openPicker();
      return G.newRun(game);
    case 'nr':
      return picker(arg, id.split(':')[2]);
    case 'map':
      game.settingsOpen = false;
      game.mapOpen = true;
      return;
    case 'share':
      shareImage(game.run, { crowdName: CROWD_LEVELS[(game.run.crowd ?? 1) - 1].name }).then(
        (how) => (game.flash = { text: how === 'shared' ? 'Shared!' : 'Saved your park as an image', age: 0 }),
        () => (game.flash = { text: "Couldn't make the image", age: 0 }),
      );
      return;
    case 'mapItem':
      game.mapFocus = { kind: arg, id: id.split(':')[2] };
      return;
    case 'mapBack':
      game.mapOpen = false;
      game.mapFocus = null;
      return;
    case 'abandon':
      // The old run stays saved until a new one starts, so Back returns to it.
      game.settingsOpen = false;
      return openPicker();
    case 'settings':
      game.focus = null;
      game.settingsOpen = true;
      return;
    case 'set':
      if (arg === 'close') game.settingsOpen = false;
      else {
        game.settings = change(game.settings, arg, id.split(':')[2]);
        saveSettings(game.settings);
        applySettings();
      }
      return;
  }
}

function openPicker() {
  const i = PARKS.findIndex((p) => p.id === (game.lastPark ?? 'classic'));
  game.picker = { park: Math.max(0, i), crowd: Math.min(game.lastCrowd ?? 1, game.profile.maxCrowd) };
}

/** New-run screen taps: cycle parks and Crowd Levels, start, or back. */
function picker(what, dir) {
  const pk = game.picker;
  if (what === 'back') game.picker = null;
  else if (what === 'park') pk.park = (pk.park + (dir === '+' ? 1 : PARKS.length - 1)) % PARKS.length;
  else if (what === 'crowd') pk.crowd = Math.max(1, Math.min(game.profile.maxCrowd, pk.crowd + (dir === '+' ? 1 : -1)));
  else if (what === 'start' && game.profile.parks.includes(PARKS[pk.park].id)) G.newRun(game, { park: PARKS[pk.park].id, crowd: pk.crowd });
}

function applySettings() {
  setVolumes(game.settings.music, game.settings.sfx);
}
applySettings();

function tap(x, y) {
  const hit0 = hitAt(x, y);
  if (game.settingsOpen) return hit0 ? activate(hit0.id) : (game.settingsOpen = false);
  if (game.picker || game.mapOpen) return hit0 && activate(hit0.id);
  if (hit0?.id === 'settings') return activate('settings');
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
    if (game.picker) picker('start');
    else if (G.busy(game)) G.skip(game);
    else if (ph === 'day') G.play(game);
    else if (ph === 'select') G.startDay(game);
    else if (ph === 'payout') G.collect(game);
    else if (ph === 'shop') G.leaveShop(game);
    else if (ph === 'pack') G.skipPack(game);
    else if (ph === 'won' || ph === 'lost') activate('newRun');
  } else if (e.key === 'Backspace' || e.key === 'Delete') G.close(game);
  else if (e.key === 'Escape') {
    if (game.settingsOpen) game.settingsOpen = false;
    else if (game.mapOpen) activate('mapBack');
    else if (game.picker) game.picker = null;
    else game.focus = null;
  }
  else if (e.key === 'm' || e.key === 'M') setMuted(!isMuted());
  else return;
  e.preventDefault();
});

// After every change to the run: note discoveries, autosave, and record a finished run.
let seenRun = null;
let recorded = null;
function track() {
  seenRun = game.run;
  let p = discover(game.profile, game.run);
  const over = game.run.phase === 'won' || game.run.phase === 'lost';
  if (over && recorded !== game.run.seed + game.runNumber && !game.anim) {
    recorded = game.run.seed + game.runNumber;
    const out = finishRun(p, game.run);
    p = out.profile;
    game.unlocked = out.unlocked;
  }
  if (p !== game.profile) {
    game.profile = p;
    saveProfile(p);
  }
  if (!playtest) saveRun(game.run);
}

/** Which music fits what's on screen. */
function moodFor(run) {
  const d = run.day;
  if (run.phase === 'won') return 'won';
  if (run.phase === 'lost') return 'lost';
  if (run.phase !== 'day' || !d) return 'calm';
  if (d.status === 'playing' && d.showtimesLeft === 1) return 'urgent';
  return ['weekday', 'weekend', 'boss'][run.dayIndex];
}

let last = performance.now();
let urgent = 0;
let stillTime = 0; // reduced motion: the background holds still
function frame(now) {
  const dt = Math.min(100, now - last);
  G.update(game, dt);
  last = now;
  music(moodFor(game.run));
  if (game.run !== seenRun) track();
  g.clearRect(0, 0, W, H);
  hits = render(g, game, now, { background: !display });
  if (display) {
    const run = game.run;
    const d = run.day;
    const lastShow = run.phase === 'day' && d?.status === 'playing' && d.showtimesLeft === 1 ? 1 : 0;
    urgent += (lastShow - urgent) * Math.min(1, dt / 400);
    if (!game.settings.reducedMotion) stillTime = now / 1000;
    display.draw(buffer, {
      time: stillTime,
      strength: strength(),
      night: Math.min(1, (run.week - 1 + run.dayIndex / 3) / Math.max(1, R.WEEK_COUNT - 1)),
      urgent,
      pulse: beat(now),
    });
  } else {
    out.imageSmoothingEnabled = false;
    out.drawImage(buffer, 0, 0);
  }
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
  /** 'webgl' when the shader pass is on, '2d' on the fallback. */
  display: () => (display ? 'webgl' : '2d'),
  /** The share image's size and PNG byte count (for tests). */
  shareInfo: async () => {
    const c = shareCanvas(game.run);
    const blob = c.convertToBlob ? await c.convertToBlob({ type: 'image/png' }) : await new Promise((r) => c.toBlob(r, 'image/png'));
    return { width: c.width, height: c.height, bytes: blob.size, type: blob.type };
  },
  buffer,
  art: { addSheet, override, sprite, names: SPRITE_NAMES },
  mascotClient: (i) => toClient(mascotX(i, Math.max(R.mascotSlots(game.run), game.run.mascots.length)) + TILE / 2, MASCOT_Y + TILE / 2),
};
document.getElementById('boot')?.remove();
// Hand-drawn sprites, if sprites/sheet.json is published next to the page.
loadSheet();
