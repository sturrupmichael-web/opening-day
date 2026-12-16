// Milestone 4 part 2 in the browser: the WebGL display pass and its 2D fallback,
// the Settings screen (saved between visits), taps landing through the CRT curve,
// and reduced motion.

import { assert, assertEq } from './harness.mjs';
import { until } from './browser.mjs';

export const browser = true;

const settings = (page) => page.evaluate(() => window.openingDay.game.settings);

export const tests = [
  ['the shader pass runs, and Settings opens from the gear', async (t) => {
    const page = await t.open({ phone: true });
    assertEq(await page.evaluate(() => window.openingDay.display()), 'webgl');
    assertEq((await settings(page)).crt, 'off', 'the CRT look is off by default');
    await t.tap(page, 'settings');
    const ids = await page.evaluate(() => window.openingDay.ids());
    assert(ids.includes('set:crt:full') && ids.includes('set:close') && !ids.includes('startDay'), ids.join(' '));
    await t.tap(page, 'set:crt:full');
    await t.tap(page, 'set:music:-');
    await t.tap(page, 'set:motion:reduced');
    const s = await settings(page);
    assertEq([s.crt, s.music, s.reducedMotion], ['full', 0.5, true]);
    await t.tap(page, 'set:close');
    assert((await page.evaluate(() => window.openingDay.ids())).includes('startDay'));
  }],
  ['text stays crisp even at Full: no colour fringes', async (t) => {
    const page = await t.open({ phone: true, query: '?seed=test&speed=20' });
    await page.evaluate(() => (window.openingDay.game.settings.crt = 'full'));
    await page.evaluate(() => new Promise((r) => setTimeout(r, 200)));
    // The "WEEK 1/8" header: light text on dark. Fringing shows as pixels where red and
    // blue pull far apart (red on one side of each stroke, blue on the other).
    const box = await page.evaluate(() => {
      const r = document.querySelector('canvas').getBoundingClientRect();
      return { x: r.left + r.width * 0.04, y: r.top + r.height * 0.008, width: r.width * 0.3, height: r.height * 0.025 };
    });
    const png = await page.screenshot({ clip: box });
    const fringe = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let bright = 0;
      let split = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (Math.max(d[i], d[i + 2]) < 120) continue;
        bright++;
        if (Math.abs(d[i] - d[i + 2]) > 90) split++;
      }
      return { bright, split };
    }, png.toString('base64'));
    assert(fringe.bright > 50, `found no text to check (${fringe.bright} bright pixels)`);
    assert(fringe.split / fringe.bright < 0.05, `${fringe.split} of ${fringe.bright} text pixels are colour-fringed`);
  }],
  ['settings are remembered on the next visit', async (t) => {
    if (t.target === 'file') return; // file:// pages don't share storage between loads reliably
    const page = await t.open();
    await t.tap(page, 'settings');
    await t.tap(page, 'set:crt:low');
    await page.reload();
    await page.waitForFunction(() => window.openingDay && !document.getElementById('boot'));
    assertEq((await settings(page)).crt, 'low');
  }],
  ['taps land through the full CRT curve, even at the edges', async (t) => {
    const page = await t.open();
    await page.evaluate(() => (window.openingDay.game.settings.crt = 'full'));
    await t.tap(page, 'startDay');
    const ids = await page.evaluate(() => window.openingDay.ids().filter((i) => i.startsWith('card:')));
    // The first and last queue slots sit nearest the curved edges.
    for (const id of [ids[0], ids[ids.length - 1]]) await t.tap(page, id);
    assertEq((await page.evaluate(() => window.openingDay.game.selected)).length, 2);
  }],
  ['reduced motion skips the card flight', async (t) => {
    const page = await t.open({ query: '?seed=test&speed=1' });
    await page.evaluate(() => (window.openingDay.game.settings.reducedMotion = true));
    await t.tap(page, 'startDay');
    await t.tap(page, (await page.evaluate(() => window.openingDay.ids().find((i) => i.startsWith('card:')))));
    await t.tap(page, 'play');
    const fly = await until(() => page.evaluate(() => window.openingDay.game.anim?.fly), 2000, 'no animation');
    assert(fly >= 320, `fly ${fly}`);
  }],
  ['without WebGL2 the game falls back to plain 2D', async (t) => {
    const page = await t.open({ query: '?seed=test&speed=20&nogl' });
    // (?nogl is read by main.js only to test this fallback.)
    assertEq(await page.evaluate(() => window.openingDay.display()), '2d');
    await t.tap(page, 'startDay');
    assertEq((await page.evaluate(() => window.openingDay.game.run)).phase, 'day');
  }],
];
