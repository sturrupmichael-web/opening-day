// Settings and the CRT curve's maths (no browser).
import { assert, assertEq } from './harness.mjs';
import { change, loadSettings } from '../src/settings.js';
import { barrel, unbarrel } from '../src/gfx/crt.js';

export const tests = [
  ['volume steps by 10% and stays between 0 and 100%', () => {
    let s = { crt: 'full', reducedMotion: false, music: 0.1, sfx: 1 };
    s = change(s, 'music', '-');
    s = change(s, 'music', '-');
    s = change(s, 'sfx', '+');
    assertEq([s.music, s.sfx], [0, 1]);
    assertEq(change(s, 'crt', 'low').crt, 'low');
    assertEq(change(s, 'motion', 'reduced').reducedMotion, true);
  }],
  ['without storage, settings fall back to defaults', () => {
    const s = loadSettings();
    assert(['off', 'low', 'full'].includes(s.crt) && s.music >= 0 && s.sfx >= 0);
  }],
  ['the curve keeps the centre and edge midpoints, and unbarrel undoes it', () => {
    assertEq(barrel([0.5, 0.5], 1), [0.5, 0.5]);
    const [, top] = barrel([0.5, 0], 1);
    assert(Math.abs(top) < 1e-9, `top edge moved to ${top}`);
    for (const p of [[0.1, 0.2], [0.9, 0.95], [0.03, 0.5]]) {
      const back = barrel(unbarrel(p, 1), 1);
      assert(Math.abs(back[0] - p[0]) < 1e-6 && Math.abs(back[1] - p[1]) < 1e-6, `${p} → ${back}`);
    }
  }],
];
