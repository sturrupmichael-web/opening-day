// One playable day in the browser, on a phone (touch) and on a desktop (mouse and keys).

import { assert, assertEq } from './harness.mjs';
import { until } from './browser.mjs';

export const browser = true;

const day = (page) => page.evaluate(() => {
  const d = window.openingDay.game.day;
  return { status: d.status, attendance: d.attendance, showtimesLeft: d.showtimesLeft, closuresLeft: d.closuresLeft, queue: d.queue.length };
});
const idle = (page) => until(() => page.evaluate(() => !window.openingDay.game.anim), 10000, 'scoring animation never finished');
const selected = (page) => page.evaluate(() => window.openingDay.game.selected.slice().sort());

async function playDayToTheEnd(t, page) {
  for (let i = 0; i < 4 && (await day(page)).status === 'playing'; i++) {
    for (const q of [0, 1, 2, 3, 4]) await t.tapCard(page, q);
    await t.tapButton(page, 'play');
    await idle(page);
  }
  return day(page);
}

export const tests = [
  ['phone: loads with a full queue and fills the screen width', async (t) => {
    const page = await t.open({ phone: true });
    assertEq(await day(page), { status: 'playing', attendance: 0, showtimesLeft: 4, closuresLeft: 3, queue: 8 });
    const w = await page.evaluate(() => document.getElementById('screen').getBoundingClientRect().width);
    assert(w >= 380, `canvas only ${w}px wide on a 390px phone`);
  }],
  ['phone: tap to select, tap again to deselect, at most 5', async (t) => {
    const page = await t.open({ phone: true });
    await t.tapCard(page, 3);
    assertEq(await selected(page), [3]);
    await t.tapCard(page, 3);
    assertEq(await selected(page), []);
    for (const q of [0, 1, 2, 3, 4, 5]) await t.tapCard(page, q);
    assertEq(await selected(page), [0, 1, 2, 3, 4]);
  }],
  ['phone: a Closure swaps cards without scoring', async (t) => {
    const page = await t.open({ phone: true });
    await t.tapCard(page, 0);
    await t.tapCard(page, 1);
    await t.tapButton(page, 'close');
    assertEq(await day(page), { status: 'playing', attendance: 0, showtimesLeft: 4, closuresLeft: 2, queue: 8 });
  }],
  ['phone: a Showtime animates its score, then adds it', async (t) => {
    const page = await t.open({ phone: true, query: '?seed=test&speed=2' });
    for (const q of [0, 1, 2]) await t.tapCard(page, q);
    await t.tapButton(page, 'play');
    const steps = await page.evaluate(() => window.openingDay.game.anim?.result.steps.length);
    assert(steps >= 2, 'no animation started');
    assertEq((await day(page)).attendance, 0, 'score landed before the animation');
    await idle(page);
    const d = await day(page);
    assert(d.attendance > 0, 'nothing scored');
    assertEq(d.showtimesLeft, 3);
  }],
  ['phone: play a whole day, then start the next one', async (t) => {
    const page = await t.open({ phone: true });
    const end = await playDayToTheEnd(t, page);
    assert(end.status === 'won' || end.status === 'lost', JSON.stringify(end));
    await t.tapButton(page, 'overlay');
    const next = await page.evaluate(() => ({ n: window.openingDay.game.dayNumber, d: window.openingDay.game.day.status }));
    assertEq(next, { n: 2, d: 'playing' });
  }],
  ['desktop: mouse and keyboard play a day', async (t) => {
    const page = await t.open();
    await t.tapCard(page, 0);
    assertEq((await selected(page)).length, 1);
    await page.keyboard.press('2');
    await page.keyboard.press('Enter');
    await idle(page);
    assertEq((await day(page)).showtimesLeft, 3);
    const end = await playDayToTheEnd(t, page);
    assert(end.status !== 'playing');
  }],
  ['same seed, same queue', async (t) => {
    const a = await t.open({ query: '?seed=same' });
    const b = await t.open({ query: '?seed=same' });
    const q = (p) => p.evaluate(() => window.openingDay.game.day.queue.map((c) => c.id));
    assertEq(await q(a), await q(b));
  }],
];
