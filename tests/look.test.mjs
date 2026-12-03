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
    assertEq((await settings(page)).crt, 'low', 'phones default to Low');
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
  ['settings are remembered on the next visit', async (t) => {
    if (t.target === 'file') return; // file:// pages don't share storage between loads reliably
    const page = await t.open();
    await t.tap(page, 'settings');
    await t.tap(page, 'set:crt:off');
    await page.reload();
    await page.waitForFunction(() => window.openingDay && !document.getElementById('boot'));
    assertEq((await settings(page)).crt, 'off');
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
