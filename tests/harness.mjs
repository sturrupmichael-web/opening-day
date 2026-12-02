// Shared test helpers: assertions and card shorthands.

import { makeCard } from '../data/rides.js';

export class AssertionError extends Error {}
export function assert(cond, msg = 'assertion failed') {
  if (!cond) throw new AssertionError(msg);
}
export function assertEq(actual, expected, msg = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new AssertionError(`${msg ? msg + ': ' : ''}expected ${e}, got ${a}`);
}
export function assertThrows(fn, pattern, msg = '') {
  try {
    fn();
  } catch (e) {
    if (pattern && !pattern.test(e.message)) throw new AssertionError(`${msg}: threw "${e.message}", expected ${pattern}`);
    return;
  }
  throw new AssertionError(`${msg || 'expected a throw'}: nothing was thrown`);
}

const LAND = { T: 'thrill', S: 'splash', B: 'story', M: 'midnight' };
const RANK = { O: 11, S: 12, I: 13, F: 14 };

/**
 * Card shorthand: rank then land letter, e.g. '7S' (7 of Splash Cove), 'IM' (Icon of
 * Midnight Row), '10T', 'FB' (Flagship of Storybook Lane). Lands: T Thrill Peak,
 * S Splash Cove, B Storybook Lane, M Midnight Row. Ranks: 2–10, O S I F.
 */
export function c(code, extra = {}) {
  const m = /^(10|[2-9]|[OSIF])([TSBM])$/.exec(code);
  if (!m) throw new Error(`Bad card code: ${code}`);
  return makeCard(RANK[m[1]] ?? Number(m[1]), LAND[m[2]], extra);
}
export const hand = (codes) => codes.split(' ').map((x) => c(x));
