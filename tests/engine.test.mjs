// Seeded RNG and the day flow: draw, play, close, win, lose, replay.

import { createRng, rand, randInt, shuffle } from '../src/engine/rng.js';
import { createDay, playShowtime, closeCards, endDay, replayDay } from '../src/engine/day.js';
import { classicDeck, LAND_IDS } from '../data/rides.js';
import { COMBOS } from '../data/combos.js';
import { dayTarget } from '../data/weeks.js';
import { assert, assertEq, assertThrows, c } from './harness.mjs';

const ids = (cards) => cards.map((x) => x.id);

export const tests = [
  ['RNG: same seed, same numbers', () => {
    const a = createRng('daily-2026-12-02');
    const b = createRng('daily-2026-12-02');
    const xs = Array.from({ length: 50 }, () => rand(a, 'deck'));
    assertEq(xs, Array.from({ length: 50 }, () => rand(b, 'deck')));
    assert(xs.every((x) => x >= 0 && x < 1));
  }],
  ['RNG: streams are independent', () => {
    const a = createRng(7);
    const b = createRng(7);
    for (let i = 0; i < 20; i++) rand(b, 'shop');
    assertEq(rand(a, 'deck'), rand(b, 'deck'), 'using the shop moved the deck');
  }],
  ['RNG: different seeds differ; randInt stays in range; state is JSON-safe', () => {
    assert(rand(createRng(1), 'deck') !== rand(createRng(2), 'deck'));
    const r = createRng('x');
    const seen = new Set(Array.from({ length: 500 }, () => randInt(r, 'packs', 1, 6)));
    assertEq([...seen].sort(), [1, 2, 3, 4, 5, 6]);
    assertEq(JSON.parse(JSON.stringify(r)), r);
  }],
  ['shuffle keeps every card and is seeded', () => {
    const deck = classicDeck();
    const s = shuffle(createRng(3), 'deck', deck);
    assertEq(ids(s).sort(), ids(deck).sort());
    assertEq(ids(s), ids(shuffle(createRng(3), 'deck', deck)));
    assert(ids(s).join() !== ids(deck).join());
  }],
  ['data: 52 unique ride cards, 13 per land; 12 combos; target curve', () => {
    const deck = classicDeck();
    assertEq(new Set(ids(deck)).size, 52);
    for (const land of LAND_IDS) assertEq(deck.filter((x) => x.land === land).length, 13);
    assertEq(COMBOS.length, 12);
    assertEq([dayTarget(1, 0), dayTarget(3, 1), dayTarget(8, 2)], [300, 3000, 100000]);
  }],
  ['a day draws a queue of 8 from a seeded deck', () => {
    const day = createDay({ seed: 'a' });
    assertEq(day.queue.length, 8);
    assertEq(day.drawPile.length, 44);
    assertEq(ids(day.queue), ids(createDay({ seed: 'a' }).queue));
  }],
  ['playing a Showtime scores, discards, refills and counts down', () => {
    const day = createDay({ seed: 'a', target: 100000 });
    const { day: next, result } = playShowtime(day, [0, 1, 2]);
    assertEq(next.attendance, result.total);
    assertEq(next.showtimesLeft, 3);
    assertEq(next.queue.length, 8);
    assertEq(next.discard.length, 3);
    assertEq(day.showtimesLeft, 4, 'input day changed');
  }],
  ['a Closure discards and redraws', () => {
    const day = closeCards(createDay({ seed: 'a' }), [0, 7]);
    assertEq([day.closuresLeft, day.queue.length, day.discard.length], [2, 8, 2]);
  }],
  ['bad moves throw', () => {
    const day = createDay({ seed: 'a' });
    assertThrows(() => playShowtime(day, []), /1 to 5/);
    assertThrows(() => playShowtime(day, [0, 1, 2, 3, 4, 5]), /1 to 5/);
    assertThrows(() => playShowtime(day, [0, 0]), /same card/);
    assertThrows(() => playShowtime(day, [9]), /no card/);
    let d = day;
    for (let i = 0; i < 3; i++) d = closeCards(d, [0]);
    assertThrows(() => closeCards(d, [0]), /No Closures/);
  }],
  ['win by reaching the target, lose by running out of Showtimes', () => {
    const won = playShowtime(createDay({ seed: 'a', target: 1 }), [0]).day;
    assertEq(won.status, 'won');
    assertThrows(() => playShowtime(won, [0]), /over/);
    let d = createDay({ seed: 'a', target: 1e9 });
    for (let i = 0; i < 4; i++) d = playShowtime(d, [0]).day;
    assertEq(d.status, 'lost');
  }],
  ['seed + move log replays the day exactly', () => {
    const opts = { seed: 'daily', target: 5000 };
    let d = createDay(opts);
    d = closeCards(d, [1, 2, 3]);
    d = playShowtime(d, [0, 1, 2, 3, 4]).day;
    d = playShowtime(d, [2, 5]).day;
    const replay = replayDay(opts, d.log);
    assertEq(replay, d);
  }],
  ['Fast Lane cards break down about 1 in 4 times and leave the deck', () => {
    let broke = 0;
    for (let s = 0; s < 400; s++) {
      const deck = [c('7T', { enhancement: 'fastLane' }), ...classicDeck().slice(1)];
      const day = createDay({ seed: s, deck, queueSize: 52, target: 1e9 });
      const i = day.queue.findIndex((x) => x.enhancement === 'fastLane');
      const { day: next, result } = playShowtime(day, [i]);
      if (result.broken.length) {
        broke++;
        assert(!next.discard.some((x) => x.enhancement === 'fastLane'), 'broken card was discarded');
      }
    }
    assert(broke > 60 && broke < 140, `broke ${broke} of 400`);
  }],
  ['Gold Trim held at day end pays 3 Tickets', () => {
    const deck = classicDeck().map((x, i) => (i < 8 ? { ...x, enhancement: 'goldTrim' } : x));
    const day = createDay({ seed: 'a', deck, queueSize: 52 });
    assertEq(endDay(day).tickets, 24);
  }],
];
