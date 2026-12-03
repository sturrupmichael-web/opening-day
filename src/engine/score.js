// Scores one Showtime. Pure: no DOM, no randomness, inputs are never changed.
//
//   score(played, state) -> { combo, scoring, steps, guests, thrill, total, tickets, onFire }
//
// Each step is one pop on screen ("+10 Guests" over a card, "×1.5" over a mascot), so
// the animation just replays the list. Every step records the running Guests and Thrill
// after it, so the counters can show them as they go.
//
// Scoring order (from the design doc):
//   1. Find the combo and load its base Guests and Thrill (raised by its level).
//   2. Score played cards left to right: rank Guests, then enhancement, edition, stamp,
//      then any mascot that triggers "when a card scores". Re-triggers repeat all of it.
//   3. Held-in-queue effects (none in Milestone 1; Gold Trim pays at day end).
//   4. Mascots left to right: every +Guests, then every +Thrill, then every ×Thrill in
//      the order they sit. A mascot's edition counts as part of that mascot.
//   5. Score = floor(Guests × Thrill). onFire if this one hand reaches the day's target.
//
// state: {
//   mascots: [{ id, edition?, state }],   held mascots, left to right
//   comboLevels?: { [comboId]: level },   default 1
//   showtimesLeft?: number,               including the one being played
//   target?: number,                      today's attendance target
//   debuffedLands?: [landId],             boss events (Thunderstorm, ...)
//   held?: [card],                        cards left in the queue
//   disabledMascots?: [index],            boss events (Grand Gala)
//   stats?: { combos: { [comboId]: n } }, run totals some mascots read
// }

import { COMBO_BY_ID, comboBase } from '../../data/combos.js';
import { RANK_BY_NUMBER, ENHANCEMENTS, EDITIONS, STAMPS } from '../../data/rides.js';
import { MASCOT_BY_ID } from '../../data/mascots.js';
import { findCombo } from './combos.js';

/** The definition whose hooks a held mascot uses: Park Planner borrows its right neighbour's. */
export function resolveMascot(mascots, i, seen = new Set()) {
  const m = mascots[i];
  const def = MASCOT_BY_ID[m.id];
  if (!def.copiesRight) return { def, self: m };
  if (seen.has(i) || i + 1 >= mascots.length) return null;
  seen.add(i);
  return resolveMascot(mascots, i + 1, seen);
}

export function cardGuests(card) {
  if (card.enhancement === 'concrete') return 0;
  return RANK_BY_NUMBER[card.rank].guests;
}

export function score(played, state = {}) {
  const mascots = state.mascots ?? [];
  const found = findCombo(played);
  const combo = COMBO_BY_ID[found.id];
  const base = comboBase(found.id, state.comboLevels?.[found.id] ?? 1);
  let guests = base.guests;
  let thrill = base.thrill;
  let tickets = 0;
  const steps = [];

  const push = (source, op, amount) => {
    if (op === 'guests') guests += amount;
    else if (op === 'thrill') thrill += amount;
    else if (op === 'xThrill') thrill *= amount;
    else if (op === 'tickets') tickets += amount;
    steps.push({ source, op, amount, guests, thrill });
  };
  const apply = (source, effect) => {
    if (!effect) return;
    if (effect.guests) push(source, 'guests', effect.guests);
    if (effect.thrill) push(source, 'thrill', effect.thrill);
    if (effect.xThrill && effect.xThrill !== 1) push(source, 'xThrill', effect.xThrill);
  };

  steps.push({ source: { kind: 'combo', id: found.id }, op: 'base', amount: null, guests, thrill });

  const disabled = new Set(state.disabledMascots ?? []);
  const resolved = mascots.map((_, i) => (disabled.has(i) ? null : resolveMascot(mascots, i)));
  const ctx = {
    combo: found.id,
    contains: found.contains,
    played,
    scoring: found.scoring.map((i) => played[i]),
    held: state.held ?? [],
    state,
  };

  // 2. Played cards, left to right.
  found.scoring.forEach((cardIndex, order) => {
    const card = played[cardIndex];
    const source = { kind: 'card', index: cardIndex };
    if (state.debuffedLands?.includes(card.land) && card.enhancement !== 'concrete') {
      steps.push({ source, op: 'debuffed', amount: null, guests, thrill });
      return;
    }
    let times = 1;
    if (card.stamp && STAMPS[card.stamp].retriggers) times += STAMPS[card.stamp].retriggers;
    if (card.enhancement === 'fastLane') times += 1;
    for (const r of resolved) times += r?.def.retriggers?.(ctx, card, order, r.self) ?? 0;

    for (let t = 0; t < times; t++) {
      if (t > 0) steps.push({ source, op: 'retrigger', amount: null, guests, thrill });
      const g = cardGuests(card);
      if (g) push(source, 'guests', g);
      if (card.enhancement) apply(source, ENHANCEMENTS[card.enhancement]);
      if (card.edition) apply(source, EDITIONS[card.edition]);
      if (card.stamp && STAMPS[card.stamp].ticketsWhenScored) push(source, 'tickets', STAMPS[card.stamp].ticketsWhenScored);
      resolved.forEach((r, mi) => {
        if (r?.def.onCardScored) apply({ kind: 'mascot', index: mi, on: cardIndex }, r.def.onCardScored(ctx, card, r.self));
      });
    }
  });

  // 3. Held-in-queue effects: none yet (hook point for Milestone 3).

  // 4. Mascots: all +Guests, then all +Thrill, then all ×Thrill, each pass left to right.
  const effects = mascots.map((m, i) => {
    const r = resolved[i];
    const own = r?.def.onHandScored?.(ctx, r.self) ?? {};
    const ed = m.edition && !disabled.has(i) ? EDITIONS[m.edition] : {};
    return {
      guests: (own.guests ?? 0) + (ed.guests ?? 0),
      thrill: (own.thrill ?? 0) + (ed.thrill ?? 0),
      xThrill: (own.xThrill ?? 1) * (ed.xThrill ?? 1),
    };
  });
  for (const key of ['guests', 'thrill', 'xThrill']) {
    effects.forEach((e, i) => apply({ kind: 'mascot', index: i }, { [key]: e[key] }));
  }

  // 5. Total.
  const total = Math.floor(guests * thrill);
  const onFire = state.target != null && total >= state.target;
  return { combo: combo.id, comboName: combo.name, scoring: found.scoring, steps, guests, thrill, total, tickets, onFire };
}
