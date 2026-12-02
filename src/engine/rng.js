// Seeded random numbers, split into independent streams (deck, shop, packs, bosses)
// so that, for example, rerolling the shop never changes which cards you draw.
// Each stream's whole state is one 32-bit number, so a run saves and resumes exactly.
// Same seed + same moves = same run. Algorithm: mulberry32.

export const STREAMS = ['deck', 'shop', 'packs', 'bosses'];

/** Turns any seed (number or string) into a 32-bit unsigned integer. FNV-1a over the text. */
export function hashSeed(seed) {
  const s = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** { deck: 123, shop: 456, ... }: one plain number per stream, safe to JSON-save. */
export function createRng(seed) {
  return Object.fromEntries(STREAMS.map((name) => [name, hashSeed(`${seed}:${name}`)]));
}

/** Next float in [0, 1) from one stream. Advances rng[stream]. */
export function rand(rng, stream) {
  if (!(stream in rng)) throw new Error(`Unknown RNG stream: ${stream}`);
  let t = (rng[stream] = (rng[stream] + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Integer in [lo, hi], inclusive. */
export function randInt(rng, stream, lo, hi) {
  return lo + Math.floor(rand(rng, stream) * (hi - lo + 1));
}

/** Returns a shuffled copy (Fisher–Yates). */
export function shuffle(rng, stream, items) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(rng, stream) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
