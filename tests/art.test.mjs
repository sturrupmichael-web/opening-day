// The look: pixel font, code-drawn sprites, and hand-drawn sprite sheets replacing them.

import { writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { assert, assertEq } from './harness.mjs';
import { ROOT } from './browser.mjs';
import { build } from '../build.mjs';

export const browser = true;

export const tests = [
  ['every sprite draws at its documented size', async (t) => {
    const page = await t.open();
    const sizes = await page.evaluate(() => {
      const names = window.openingDay.art.names;
      return names.map((n) => {
        const c = window.openingDay.art.sprite(n);
        return [n, c.width, c.height];
      });
    });
    const want = { ride: [36, 32], mascot: [24, 24], icon: [16, 16], card: [46, 64], building: [16, 16], skyline: [48, 40], balloon: [9, 16] };
    // Rides, mascots, icons, card back, then Park Map buildings (lit and dark), skyline rides, balloons.
    assertEq(sizes.length, 52 + 24 + 6 + 1 + 12 + 4 + 6);
    for (const [n, w, h] of sizes) assertEq([w, h], want[n.split(':')[0]], n);
  }],
  ['a sprite sheet frame replaces the code-drawn sprite', async (t) => {
    const page = await t.open();
    const replaced = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 48;
      c.height = 24;
      const g = c.getContext('2d');
      g.fillStyle = '#00ff00';
      g.fillRect(24, 0, 24, 24);
      const n = window.openingDay.art.addSheet({ frames: [{ filename: 'mascot:ticketTaker.png', frame: { x: 24, y: 0, w: 24, h: 24 } }, { filename: 'not-a-sprite', frame: { x: 0, y: 0, w: 1, h: 1 } }] }, c);
      const s = window.openingDay.art.sprite('mascot:ticketTaker');
      const px = s.getContext('2d').getImageData(5, 5, 1, 1).data;
      return { n, px: [...px] };
    });
    assertEq(replaced, { n: 1, px: [0, 255, 0, 255] });
  }],
];

// The build bakes sprites/sheet.* into index.html when they exist.
async function buildWithSheet() {
  const dir = ROOT + 'sprites/';
  const had = existsSync(dir);
  if (had) return null; // never touch a real sheet
  mkdirSync(dir);
  try {
    // 1 × 1 transparent PNG.
    writeFileSync(dir + 'sheet.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64'));
    writeFileSync(dir + 'sheet.json', JSON.stringify({ frames: { 'icon:plan': { frame: { x: 0, y: 0, w: 1, h: 1 } } } }));
    return await build({ quiet: true, write: false });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
tests.push(['the build bakes a sprite sheet into the page', async () => {
  const html = await buildWithSheet();
  if (html === null) return;
  assert(html.includes('id="sprite-sheet"'), 'no baked sheet');
  assert(html.includes('data:image/png;base64,'), 'no image');
}]);
