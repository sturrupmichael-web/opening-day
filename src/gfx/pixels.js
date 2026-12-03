// A tiny pixel canvas for drawing sprites by hand in code: set pixels, lines, rects,
// circles, dithered gradients, and a 1 px ink outline around everything drawn.
// Every sprite in the game starts life here (see sprites.js); a sprite sheet from
// Aseprite can replace any of them (see atlas.js).

export const INK = '#120E1F';

export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const parse = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

/** Lighter (f > 1) or darker (f < 1) version of a colour. */
export function tone(hex, f) {
  const c = parse(hex);
  return f >= 1 ? toHex(c.map((v) => v + (255 - v) * (f - 1))) : toHex(c.map((v) => v * f));
}

/** Mixes two colours, t = 0 → a, 1 → b. */
export function mix(a, b, t) {
  const x = parse(a);
  const y = parse(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

// 4 × 4 Bayer matrix for ordered dithering (gradients are dithered, never smooth).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export class Pix {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null); // colour per pixel, null = empty
    this.layer = new Uint8Array(w * h); // 1 = part of the outlined shape
  }

  set(x, y, c, shape = true) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    this.px[y * this.w + x] = c;
    if (shape) this.layer[y * this.w + x] = 1;
  }

  get(x, y) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x];
  }

  rect(x, y, w, h, c, shape = true) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, shape);
  }

  line(x0, y0, x1, y1, c, shape = true) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c, shape);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** Filled circle; `shade` lights the top-left and darkens the bottom-right. */
  disc(cx, cy, r, c, { shade = true, shape = true } = {}) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r + r * 0.3) continue;
        let col = c;
        if (shade) {
          const d = (x + y) / (2 * r || 1);
          col = d < -0.45 ? tone(c, 1.3) : d > 0.4 ? tone(c, 0.7) : c;
        }
        this.set(cx + x, cy + y, col, shape);
      }
    }
  }

  ring(cx, cy, r, c, shape = true) {
    for (let a = 0; a < Math.PI * 2; a += 0.5 / Math.max(1, r)) this.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r, c, shape);
  }

  /** Vertical dithered gradient from `top` to `bottom` over the rect (background, no outline). */
  gradient(x, y, w, h, top, bottom, steps = 4) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const t = (j / Math.max(1, h - 1)) * (steps - 1);
        const k = Math.floor(t) + (t - Math.floor(t) > BAYER[((y + j) % 4) * 4 + ((x + i) % 4)] ? 1 : 0);
        this.set(x + i, y + j, mix(top, bottom, Math.min(1, k / (steps - 1))), false);
      }
    }
  }

  /** Dithers between two colours at density t (0–1) over a rect, background layer. */
  dither(x, y, w, h, a, b, t) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, t > BAYER[((y + j) % 4) * 4 + ((x + i) % 4)] ? b : a, false);
  }

  /** Adds a 1 px ink outline around the shape layer (over the background). */
  outline(ink = INK) {
    const add = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.layer[y * this.w + x]) continue;
        const near = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dy]) => {
          const xx = x + dx;
          const yy = y + dy;
          return xx >= 0 && yy >= 0 && xx < this.w && yy < this.h && this.layer[yy * this.w + xx];
        });
        if (near) add.push([x, y]);
      }
    }
    for (const [x, y] of add) this.set(x, y, ink, false);
    return this;
  }

  /** Merges another Pix on top at (ox, oy). */
  stamp(other, ox = 0, oy = 0) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const c = other.px[y * other.w + x];
        if (c) this.set(ox + x, oy + y, c, !!other.layer[y * other.w + x]);
      }
    }
    return this;
  }

  toCanvas() {
    const c = makeCanvas(this.w, this.h);
    const g = c.getContext('2d');
    const img = g.createImageData(this.w, this.h);
    this.px.forEach((col, i) => {
      if (!col) return;
      img.data.set(parse(col), i * 4);
      img.data[i * 4 + 3] = 255;
    });
    g.putImageData(img, 0, 0);
    return c;
  }
}
