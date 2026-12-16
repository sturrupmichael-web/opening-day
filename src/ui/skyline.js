// The park skyline: it grows behind the game as a run goes on. A ride silhouette rises
// for each week cleared, a balloon floats up for each mascot held, and fireworks go off
// for every hand that scored over 10× its day's target. The end screen shows it, and
// Share saves it as an image. Cosmetic only: it never changes scoring.

import { LAND_IDS } from '../../data/rides.js';
import { PARK_BY_ID } from '../../data/parks.js';
import { WEEK_COUNT } from '../engine/run.js';
import { sprite } from '../gfx/sprites.js';
import { BALLOON_COLOURS } from '../gfx/park.js';
import { drawText } from '../gfx/font.js';
import { makeCanvas } from '../gfx/pixels.js';

function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** What the skyline shows for a run. */
export function skylinePieces(run) {
  const weeks = run.phase === 'won' ? WEEK_COUNT : run.week - 1;
  const h = hash(run.seed);
  const rides = Array.from({ length: weeks }, (_, i) => LAND_IDS[(h + i * 7 + (i >> 1)) % 4]);
  return { rides, balloons: run.mascots.length, fireworks: Math.min(6, run.stats.bigHands ?? 0) };
}

/**
 * Draws the skyline with its ground line at `baseY`, across the full width `w`.
 * `still` (reduced motion) stops the balloons' bob and freezes the fireworks.
 */
export function drawSkyline(g, run, time, { baseY, w = 270, still = false, alpha = 1 } = {}) {
  const { rides, balloons, fireworks } = skylinePieces(run);
  const t = still ? 0 : time;
  g.globalAlpha = alpha;
  // Rides: spread evenly, alternating slightly up and down so they overlap like a skyline.
  const n = rides.length;
  rides.forEach((land, i) => {
    const x = n === 1 ? (w - 48) / 2 : 2 + (i * (w - 52)) / Math.max(1, n - 1);
    g.drawImage(sprite(`skyline:${land}`), Math.round(x), baseY - 40 + (i % 2) * 3);
  });
  // Balloons drift above, each on its own slow bob.
  for (let i = 0; i < balloons; i++) {
    const x = Math.round(((i + 0.5) * w) / Math.max(balloons, 1) - 4);
    const y = Math.round(baseY - 58 - (i % 2) * 8 + Math.sin(t / 900 + i * 1.7) * 2);
    g.drawImage(sprite(`balloon:${i % BALLOON_COLOURS.length}`), x, y);
  }
  // Fireworks: bursts that open and fade, each on its own clock.
  for (let i = 0; i < fireworks; i++) {
    const period = 1700 + i * 230;
    const k = still ? 0.35 : ((t + i * 610) % period) / period;
    if (k > 0.75) continue;
    const cx = Math.round(((i * 97 + 40) % (w - 40)) + 20);
    const cy = baseY - 70 - ((i * 37) % 30);
    const r = Math.round(2 + k * 14);
    g.fillStyle = BALLOON_COLOURS[(i + 2) % BALLOON_COLOURS.length];
    g.globalAlpha = alpha * (1 - k / 0.75);
    for (let a = 0; a < 12; a++) {
      const an = (a / 12) * Math.PI * 2;
      g.fillRect(Math.round(cx + Math.cos(an) * r), Math.round(cy + Math.sin(an) * r), 2, 2);
    }
    g.globalAlpha = alpha;
  }
  g.globalAlpha = 1;
}

/** A 540 × 540 PNG-ready canvas of the run's park, for sharing. */
export function shareCanvas(run, { crowdName } = {}) {
  const S = 270;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  // Banded dusk-to-night sky, then a few stars.
  const bands = ['#0B0820', '#120E33', '#1B1540', '#261B4F', '#3A2463'];
  bands.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(0, (i * S) / bands.length, S, S / bands.length + 1);
  });
  const h = hash(run.seed);
  g.fillStyle = '#FFF6E6';
  for (let i = 0; i < 40; i++) g.fillRect((h * (i + 1) * 13) % S, ((h >> 3) * (i + 7) * 7) % 150, 1, 1);
  g.fillStyle = '#1A1238';
  g.fillRect(0, S - 22, S, 22);
  drawSkyline(g, run, 1200, { baseY: S - 22, w: S, still: true });
  const won = run.phase === 'won';
  drawText(g, 'OPENING DAY', S / 2, 14, { scale: 3, colour: '#F2B33D', align: 'center', outline: true });
  drawText(g, PARK_BY_ID[run.park ?? 'classic'].name.toUpperCase(), S / 2, 44, { scale: 2, colour: '#FFF6E6', align: 'center', outline: true });
  const line = won ? 'Season complete!' : `Reached week ${run.week} of ${WEEK_COUNT}`;
  drawText(g, line, S / 2, 66, { scale: 1, colour: '#FFF6E6', align: 'center', outline: true });
  drawText(g, `Crowd Level ${run.crowd ?? 1}${crowdName ? `: ${crowdName}` : ''}`, S / 2, 78, { scale: 1, colour: '#C9B8F0', align: 'center', outline: true });
  drawText(g, `Best Showtime ${run.stats.bestHand.toLocaleString('en-US')}`, S / 2, 90, { scale: 1, colour: '#C9B8F0', align: 'center', outline: true });
  drawText(g, 'michaelsturrup.com/opening-day', S / 2, S - 13, { scale: 1, colour: '#7A6CA0', align: 'center', outline: false });
  const out = makeCanvas(S * 2, S * 2);
  const o = out.getContext('2d');
  o.imageSmoothingEnabled = false;
  o.drawImage(c, 0, 0, S * 2, S * 2);
  return out;
}

/** Shares the image (phone share sheet) or downloads it. Resolves to 'shared' | 'saved'. */
export async function shareImage(run, opts) {
  const canvas = shareCanvas(run, opts);
  const blob = canvas.convertToBlob ? await canvas.convertToBlob({ type: 'image/png' }) : await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const name = `opening-day-${run.seed}.png`;
  const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'image/png' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My Opening Day park' });
      return 'shared';
    } catch {
      // Cancelled or refused: fall through to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'saved';
}
