// The full run in the browser: week preview, playing a day, payout, the Gift Shop,
// packs, consumables, reordering mascots, and losing. Phone (touch) and desktop (mouse).

import { assert, assertEq } from './harness.mjs';
import { until } from './browser.mjs';
import { bestPlay } from '../src/sim/bot.js';

export const browser = true;

const run = (page) => page.evaluate(() => window.openingDay.game.run);
const phase = async (page) => (await run(page)).phase;
const idle = (page) => until(() => page.evaluate(() => !window.openingDay.game.anim), 15000, 'scoring animation never finished');
const setRun = (page, patch) => page.evaluate((patch) => Object.assign(window.openingDay.game.run, patch), patch);

/** Plays the current day with the bot's best hands until it's won or lost. */
async function playDay(t, page) {
  for (let i = 0; i < 12 && (await phase(page)) === 'day'; i++) {
    const { idx } = bestPlay((await run(page)).day);
    for (const q of idx) await t.tap(page, `card:${q}`);
    await t.tap(page, 'play');
    await idle(page);
  }
  return phase(page);
}

export const tests = [
  ['phone: a run opens on the week preview', async (t) => {
    const page = await t.open({ phone: true });
    const r = await run(page);
    assertEq([r.phase, r.week, r.dayIndex, r.tickets], ['select', 1, 0, 4]);
    const ids = await page.evaluate(() => window.openingDay.ids());
    assert(ids.includes('startDay') && ids.includes('skipDay'), ids.join(' '));
  }],
  ['phone: win a day, collect, shop, and move on', async (t) => {
    const page = await t.open({ phone: true, query: '?seed=shop-test&speed=40&mascots=ticketTaker,twinSpinners,coasterNerd' });
    await t.tap(page, 'startDay');
    assertEq(await phase(page), 'day');
    assertEq(await playDay(t, page), 'payout');
    const before = (await run(page)).tickets;
    const total = (await run(page)).payout.total;
    await t.tap(page, 'collect');
    let r = await run(page);
    assertEq(r.phase, 'shop');
    assertEq(r.tickets, before + total);
    await setRun(page, { tickets: 40 });
    await t.tap(page, 'shelf:0');
    assert((await page.evaluate(() => window.openingDay.game.focus))?.type === 'shelf', 'no info panel');
    await t.tap(page, 'panel:buy');
    r = await run(page);
    assert(r.shop.shelf[0].sold, 'not bought');
    assert(r.tickets < 40, 'not paid for');
    await t.tap(page, 'reroll');
    assertEq((await run(page)).shop.rerolls, 1);
    await t.tap(page, 'leave');
    r = await run(page);
    assertEq([r.phase, r.dayIndex], ['select', 1]);
  }],
  ['phone: buy and open a Souvenir Pack', async (t) => {
    const page = await t.open({ phone: true, query: '?seed=pack-test&speed=40&mascots=ticketTaker,twinSpinners' });
    await t.tap(page, 'startDay');
    await playDay(t, page);
    await t.tap(page, 'collect');
    await setRun(page, { tickets: 40 });
    await t.tap(page, 'pack:0');
    await t.tap(page, 'panel:buy');
    assertEq(await phase(page), 'pack');
    await t.tap(page, 'choice:0');
    const take = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.openingDay.client('panel:take'))))));
    assert(take, 'no Take button');
    const r0 = await run(page);
    if (await page.evaluate(() => !window.openingDay.R.packProblem(window.openingDay.game.run, 0))) {
      await t.tap(page, 'panel:take');
      const r1 = await run(page);
      assertEq(r1.phase, 'shop');
      assert(r1.deck.length > r0.deck.length || r1.mascots.length > r0.mascots.length || r1.consumables.length > r0.consumables.length || JSON.stringify(r1.comboLevels) !== JSON.stringify(r0.comboLevels), 'took nothing');
    } else {
      await t.tap(page, 'skipPack');
      assertEq(await phase(page), 'shop');
    }
  }],
  ['phone: use a Blueprint on selected cards', async (t) => {
    const page = await t.open({ phone: true });
    await setRun(page, { consumables: ['renovate'] });
    await t.tap(page, 'startDay');
    await t.tap(page, 'card:0');
    await t.tap(page, 'card:1');
    await t.tap(page, 'consumable:0');
    await t.tap(page, 'panel:use');
    const r = await run(page);
    assertEq(r.consumables, []);
    assertEq([r.day.queue[0].enhancement, r.day.queue[1].enhancement], ['neon', 'neon']);
  }],
  ['phone: skipping a day gives its Promo Tag', async (t) => {
    const page = await t.open({ phone: true });
    const tag = (await run(page)).weekPlan.tags[0];
    await t.tap(page, 'skipDay');
    const r = await run(page);
    assertEq(r.dayIndex, 1);
    if (tag === 'doubleTickets') assert(r.doublePay, 'no double pay');
    if (tag === 'freeMascot') assertEq(r.mascots.length, 1);
    if (tag === 'freePack') assertEq(r.phase, 'pack');
  }],
  ['desktop: drag a mascot to reorder', async (t) => {
    const page = await t.open({ query: '?seed=drag&mascots=ticketTaker,churroCart,coasterNerd' });
    const from = await page.evaluate(() => window.openingDay.mascotClient(0));
    const to = await page.evaluate(() => window.openingDay.mascotClient(2));
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    await page.mouse.move((from[0] + to[0]) / 2, from[1], { steps: 4 });
    await page.mouse.move(to[0] + 4, to[1], { steps: 4 });
    await page.mouse.up();
    assertEq((await run(page)).mascots.map((m) => m.id), ['churroCart', 'coasterNerd', 'ticketTaker']);
  }],
  ['desktop: tap a mascot to sell it at the week preview', async (t) => {
    const page = await t.open({ query: '?seed=sell&mascots=ticketTaker' });
    await t.tap(page, 'mascot:0');
    await t.tap(page, 'panel:sell');
    const r = await run(page);
    assertEq([r.mascots.length, r.tickets], [0, 6]);
  }],
  ['desktop: losing ends the run, and New Run starts another', async (t) => {
    const page = await t.open();
    await t.tap(page, 'startDay');
    for (let i = 0; i < 4; i++) {
      await t.tap(page, 'card:0');
      await t.tap(page, 'play');
      await idle(page);
    }
    assertEq(await phase(page), 'lost');
    await t.tap(page, 'newRun');
    const r = await run(page);
    assertEq([r.phase, r.week], ['select', 1]);
    assert(r.seed !== 'test', 'same seed again');
  }],
  ['same seed, same run', async (t) => {
    const a = await t.open({ query: '?seed=same' });
    const b = await t.open({ query: '?seed=same' });
    for (const p of [a, b]) await t.tap(p, 'startDay');
    const q = (p) => p.evaluate(() => window.openingDay.game.run.day.queue.map((c) => c.id));
    assertEq(await q(a), await q(b));
  }],
];
