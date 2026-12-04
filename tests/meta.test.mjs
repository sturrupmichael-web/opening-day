// Milestone 5: starting parks and Crowd Levels in the engine.

import * as R from '../src/engine/run.js';
import { PARKS, PARK_BY_ID } from '../data/parks.js';
import { CROWD_LEVELS, crowdRules } from '../data/crowd.js';
import { BOSSES } from '../data/bosses.js';
import { playRun } from '../src/sim/bot.js';
import { newProfile, discover, finishRun } from '../src/profile.js';
import { skylinePieces } from '../src/ui/skyline.js';
import { assert, assertEq } from './harness.mjs';

const lands = (deck) => deck.reduce((n, c) => ((n[c.land] = (n[c.land] ?? 0) + 1), n), {});

/** Wins today's day in one hand and collects, landing in the shop. */
function toShop(run) {
  run = R.startDay(run);
  run.day.target = 1;
  run = R.play(run, [0]).run;
  return R.collectPayout(run);
}

export const tests = [
  ['six starting parks, Classic open from the start', () => {
    assertEq(PARKS.map((p) => p.id), ['classic', 'waterpark', 'haunt', 'boardwalk', 'kiddie', 'megaresort']);
    assert(!PARK_BY_ID.classic.unlock);
    for (const p of PARKS) assertEq(new Set(p.deck().map((c) => c.id)).size, p.deck().length, `${p.id}: card ids are unique`);
  }],
  ['Waterpark: half Splash Cove, and a Rain Poncho to start', () => {
    const run = R.createRun({ seed: 'w', park: 'waterpark' });
    assertEq([run.deck.length, lands(run.deck).splash], [52, 26]);
    assertEq(run.mascots.map((m) => m.id), ['rainPoncho']);
  }],
  ['Haunt Park: all Midnight Row with Night Lights, and −1 Showtime', () => {
    const run = R.startDay(R.createRun({ seed: 'h', park: 'haunt' }));
    assert(run.deck.every((c) => c.land === 'midnight' && c.enhancement === 'nightLights'));
    assertEq(run.day.showtimesLeft, 3);
  }],
  ['Boardwalk Pier: +10 Tickets, shop prices +1', () => {
    const base = R.createRun({ seed: 'b' });
    const run = R.createRun({ seed: 'b', park: 'boardwalk' });
    assertEq(run.tickets, base.tickets + 10);
    assertEq(R.priceOf(run, 5), R.priceOf(base, 5) + 1);
  }],
  ['Kiddie Land: no headliners, 6 mascot slots', () => {
    const run = R.createRun({ seed: 'k', park: 'kiddie' });
    assertEq(run.deck.length, 40);
    assert(run.deck.every((c) => c.rank < 11 || c.rank === 14));
    assertEq(R.mascotSlots(run), 6);
  }],
  ['Megaresort: 12 Flagships, targets ×1.25', () => {
    const run = R.createRun({ seed: 'm', park: 'megaresort' });
    assertEq(run.deck.filter((c) => c.rank === 14).length, 12);
    assertEq(R.today(run).target, Math.round(R.today(R.createRun({ seed: 'm' })).target * 1.25));
  }],
  ['Crowd Levels stack: each keeps the rules below it', () => {
    assertEq(CROWD_LEVELS.length, 8);
    assertEq(crowdRules(1), { targetGrowth: 0, anyBoss: false, upkeep: 0, closures: 0, rentals: 0, bossShowtimes: 0 });
    const top = crowdRules(8);
    assertEq([top.targetGrowth, top.anyBoss, top.upkeep, top.closures, top.bossShowtimes], [0.1, true, 1, -1, -1]);
    assert(top.rentals > 0);
  }],
  ['Crowd 2: targets grow 5% a week', () => {
    const run = R.createRun({ seed: 'c', crowd: 2 });
    run.week = 3;
    const base = R.createRun({ seed: 'c' });
    base.week = 3;
    assertEq(R.today(run).target, Math.round(R.today(base).target * 1.1));
  }],
  ['Crowd 3: any Boss Event can turn up in week 1', () => {
    const seen = new Set();
    for (let i = 0; i < 60; i++) seen.add(R.createRun({ seed: `boss${i}`, crowd: 3 }).weekPlan.boss.id);
    assert([...seen].some((id) => BOSSES.find((b) => b.id === id).minWeek > 1), [...seen].join(' '));
  }],
  ['Crowd 4: mascot upkeep comes out of the payout', () => {
    let run = R.createRun({ seed: 'u', crowd: 4, park: 'waterpark' });
    run = R.startDay(run);
    run.day.target = 1;
    run = R.play(run, [0]).run;
    const line = run.payout.lines.find((l) => l.label.startsWith('Mascot upkeep'));
    assertEq(line?.tickets, -1);
  }],
  ['Crowd 5: −1 Closure; Crowd 8: −1 Showtime on Boss Events', () => {
    assertEq(R.startDay(R.createRun({ seed: 's', crowd: 5 })).day.closuresLeft, 2);
    const run = R.createRun({ seed: 's', crowd: 8 });
    run.dayIndex = 2;
    run.weekPlan.boss = BOSSES.find((b) => b.id === 'thunderstorm');
    assertEq(R.startDay(run).day.showtimesLeft, 3);
  }],
  ['Crowd 6: Rented mascots cost 1 and go home after 5 days', () => {
    let run;
    let item;
    for (let i = 0; i < 40 && !item; i++) {
      run = toShop(R.createRun({ seed: `rent${i}`, crowd: 6 }));
      item = run.shop.shelf.find((s) => s.kind === 'mascot' && s.mascot.rented);
    }
    assert(item, 'no Rented mascot in 40 shops');
    assertEq(item.price, 1);
    run.tickets = 10;
    run = R.buy(run, 'shelf', run.shop.shelf.indexOf(item));
    const id = item.mascot.id;
    for (let d = 0; d < 5; d++) {
      assert(run.mascots.some((m) => m.id === id), `still here after ${d} days`);
      run = R.leaveShop(run);
      if (R.isBossDay(run) || run.phase !== 'select') run.dayIndex = 0;
      run = toShop(run);
    }
    assert(!run.mascots.some((m) => m.id === id), 'went home');
  }],
  ['park and Crowd Level replay exactly from seed + log', () => {
    const opts = { park: 'megaresort', crowd: 6 };
    const run = playRun('replay-meta', opts);
    assert(run.log.length > 10);
    assertEq(R.replayRun({ seed: 'replay-meta', ...opts }, run.log), run);
  }],
];

// ---------- profile: unlocks, discoveries ----------

const ended = (patch) => ({ ...R.createRun({ seed: 'end' }), ...patch });

tests.push(
  ['winning a run unlocks the Waterpark and Crowd Level 2', () => {
    const { profile, unlocked } = finishRun(newProfile(), ended({ phase: 'won', week: 8 }));
    assert(profile.parks.includes('waterpark'));
    assertEq(profile.maxCrowd, 2);
    assertEq([profile.runs, profile.wins], [1, 1]);
    assertEq(unlocked.map((u) => u.id ?? u.level), ['waterpark', 'boardwalk', 2]);
  }],
  ['reaching week 6 unlocks Boardwalk Pier, even in a loss', () => {
    const { profile } = finishRun(newProfile(), ended({ phase: 'lost', week: 6 }));
    assert(profile.parks.includes('boardwalk') && !profile.parks.includes('waterpark'));
    assertEq([profile.maxCrowd, profile.bestWeek], [1, 6]);
  }],
  ['Haunt Park needs Night Owl at the win; Kiddie Land a win on Crowd 2', () => {
    let { profile } = finishRun(newProfile(), ended({ phase: 'won', week: 8, mascots: [{ id: 'nightOwl', state: {} }] }));
    assert(profile.parks.includes('haunt') && !profile.parks.includes('kiddie'));
    ({ profile } = finishRun(profile, ended({ phase: 'won', week: 8, crowd: 2 })));
    assert(profile.parks.includes('kiddie'));
    assertEq(profile.maxCrowd, 3);
  }],
  ['the Park Map finds mascots, consumables, bosses and the park', () => {
    const run = toShop(R.createRun({ seed: 'disc', park: 'waterpark' }));
    const p = discover(newProfile(), run);
    assert(p.found.mascots.includes('rainPoncho'));
    assert(p.found.parks.includes('waterpark'));
    assert(p.found.bosses.includes(run.weekPlan.boss.id));
    for (const item of run.shop.shelf) {
      if (item.kind === 'mascot') assert(p.found.mascots.includes(item.mascot.id));
      else assert(p.found.consumables.includes(item.id));
    }
    assertEq(discover(p, run), p, 'nothing new: same object');
  }],
  ['the skyline: a ride per week cleared, a balloon per mascot, fireworks per big hand', () => {
    const run = R.createRun({ seed: 'sky', park: 'waterpark' });
    assertEq(skylinePieces(run), { rides: [], balloons: 1, fireworks: 0 });
    run.week = 4;
    run.stats.bigHands = 2;
    assertEq(skylinePieces(run).rides.length, 3);
    assertEq(skylinePieces({ ...run, phase: 'won' }).rides.length, 8);
    assertEq(skylinePieces(run).fireworks, 2);
  }],
  ['a hand over 10× the target counts as a big hand', () => {
    let run = R.startDay(R.createRun({ seed: 'big' }));
    run.day.target = 1;
    run = R.play(run, [0, 1]).run;
    assertEq(run.stats.bigHands, 1);
  }],
);
