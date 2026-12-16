// Optional hand-drawn sprites. Put an Aseprite export in sprites/ (File > Export Sprite
// Sheet: sprites/sheet.png plus sprites/sheet.json, JSON "Hash" or "Array", each frame
// named after the sprite it replaces). `npm run build` bakes it into index.html, and
// those frames replace the code-drawn sprites of the same name. Anything not in the
// sheet keeps its code-drawn version. In dev.html, add ?sprites=1 to load it live.
//
// Sprite names (sizes in pixels):
//   ride:<land>:<rank>   36 × 32  card art window; land thrill | splash | story | midnight,
//                                 rank 2–10, 11 Opener, 12 Star, 13 Icon, 14 Flagship
//   mascot:<id>          24 × 24  portrait (ids in data/mascots.js)
//   icon:<id>            16 × 16  blueprint | plan | fireworks | pack | voucher | ticket
//   card:back            46 × 64  card back
//   building:<b>[:dark]  16 × 16  Park Map buildings, lit and (":dark") not yet found;
//                                 b = booth | tent | gate | kiosk-blueprint | kiosk-plan | kiosk-fireworks
//   skyline:<land>       48 × 40  a ride silhouette in the background skyline
//   balloon:<0-5>         9 × 16  a mascot balloon over the skyline
// See docs/ART.md.

import { LAND_IDS, RANKS } from '../../data/rides.js';
import { MASCOTS } from '../../data/mascots.js';
import { makeCanvas } from './pixels.js';
import { PARK_SPRITE_NAMES } from './park.js';

export const SPRITE_NAMES = [
  ...LAND_IDS.flatMap((land) => RANKS.map((r) => `ride:${land}:${r.rank}`)),
  ...MASCOTS.map((m) => `mascot:${m.id}`),
  ...['blueprint', 'plan', 'fireworks', 'pack', 'voucher', 'ticket'].map((i) => `icon:${i}`),
  'card:back',
  ...PARK_SPRITE_NAMES,
];

const frames = new Map();
let version = 0;

export const override = (name) => frames.get(name) ?? null;
/** Changes whenever a sheet loads, so caches of composed art know to redraw. */
export const atlasVersion = () => version;

/** Reads an Aseprite JSON (hash or array) and its image into named frames. */
export function addSheet(json, image) {
  const list = Array.isArray(json.frames) ? json.frames.map((f) => [f.filename, f]) : Object.entries(json.frames);
  for (const [rawName, f] of list) {
    const name = rawName.replace(/\.(png|aseprite|ase)$/i, '').replace(/\s+\d+$/, '');
    if (!SPRITE_NAMES.includes(name)) continue;
    const { x, y, w, h } = f.frame;
    const c = makeCanvas(w, h);
    c.getContext('2d').drawImage(image, x, y, w, h, 0, 0, w, h);
    frames.set(name, c);
  }
  version++;
  return frames.size;
}

/**
 * Loads the sprite sheet: the copy baked into the page by the build, or (dev.html with
 * ?sprites=1) sprites/sheet.json + .png. Resolves to the number of sprites replaced.
 */
export async function loadSheet() {
  try {
    const baked = typeof document !== 'undefined' && document.getElementById('sprite-sheet');
    let json;
    let src;
    if (baked) {
      ({ json, png: src } = JSON.parse(baked.textContent));
    } else if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('sprites')) {
      const res = await fetch('sprites/sheet.json');
      if (!res.ok) return 0;
      json = await res.json();
      src = 'sprites/sheet.png';
    } else return 0;
    const image = new Image();
    image.src = src;
    await image.decode();
    return addSheet(json, image);
  } catch {
    return 0;
  }
}
