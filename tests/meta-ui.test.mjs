// Milestone 5 in the browser: choosing a park and Crowd Level, the Park Map, autosave
// and resume, and the end screen's skyline and Share image.

import { assert, assertEq } from './harness.mjs';
import { until } from './browser.mjs';

export const browser = true;

const game = (page) => page.evaluate(() => window.openingDay.game);
const ids = (page) => page.evaluate(() => window.openingDay.ids());
const ready = (page) => page.waitForFunction(() => window.openingDay && !document.getElementById('boot'));

export const tests = [
  ['choose an unlocked park and Crowd Level for a new run', async (t) => {
    const page = await t.open({ phone: true });
    await page.evaluate(() => Object.assign(window.openingDay.game.profile, { parks: ['classic', 'kiddie'], maxCrowd: 3 }));
    await t.tap(page, 'settings');
    await t.tap(page, 'abandon');
    // Waterpark (park 2) is still locked: Start does nothing.
    await t.tap(page, 'nr:park:+');
    await t.tap(page, 'nr:start');
    assert((await ids(page)).includes('nr:start'), 'locked park started');
    for (let i = 0; i < 3; i++) await t.tap(page, 'nr:park:+'); // → Kiddie Land (park 5)
    for (let i = 0; i < 4; i++) await t.tap(page, 'nr:crowd:+'); // capped at 3
    await t.tap(page, 'nr:start');
    const g = await game(page);
    assertEq([g.run.park, g.run.crowd, g.run.phase, g.run.deck.length], ['kiddie', 3, 'select', 40]);
  }],
  ['the Park Map lights what you have found', async (t) => {
    const page = await t.open();
    await t.tap(page, 'settings');
    await t.tap(page, 'map');
    const all = (await ids(page)).filter((i) => i.startsWith('mapItem:'));
    assertEq(all.length, 80);
    const found = await page.evaluate(() => window.openingDay.game.profile.found);
    assert(found.parks.includes('classic') && found.bosses.length === 1, JSON.stringify(found));
    await t.tap(page, 'mapItem:parks:waterpark');
    assertEq((await game(page)).mapFocus, { kind: 'parks', id: 'waterpark' });
    await t.tap(page, 'mapBack');
    assert((await ids(page)).includes('startDay'));
  }],
  ['the run in progress survives a reload', async (t) => {
    if (t.target === 'file') return; // file:// pages don't keep storage between loads reliably
    const page = await t.open({ query: '?speed=40' }); // no seed: autosave is on
    await t.tap(page, 'startDay');
    await t.tap(page, (await ids(page)).find((i) => i.startsWith('card:')));
    await t.tap(page, 'play');
    await until(() => page.evaluate(() => !window.openingDay.game.anim), 10000, 'scoring never finished');
    const before = (await game(page)).run;
    await page.reload();
    await ready(page);
    const after = (await game(page)).run;
    assertEq([after.seed, after.phase, after.log], [before.seed, before.phase, before.log]);
    assertEq(after.day.attendance, before.day.attendance);
  }],
  ['the end screen shows your park, and Share saves an image', async (t) => {
    const page = await t.open({ query: '?seed=end&speed=40' });
    await t.tap(page, 'startDay');
    await page.evaluate(() => {
      const g = window.openingDay.game;
      const run = structuredClone(g.run);
      Object.assign(run, { phase: 'lost', week: 6 });
      run.stats.bigHands = 2;
      g.run = run;
    });
    await until(async () => (await ids(page)).includes('share'), 3000, 'no Share button');
    const g = await game(page);
    assert(g.profile.parks.includes('boardwalk'), 'week 6 unlocks Boardwalk Pier');
    assertEq(g.unlocked.map((u) => u.id), ['boardwalk']);
    const info = await page.evaluate(() => window.openingDay.shareInfo());
    assertEq([info.width, info.height, info.type], [540, 540, 'image/png']);
    assert(info.bytes > 2000, `${info.bytes} bytes`);
    const download = page.waitForEvent('download', { timeout: 5000 });
    await t.tap(page, 'share');
    assertEq((await download).suggestedFilename(), 'opening-day-end.png');
  }],
];
