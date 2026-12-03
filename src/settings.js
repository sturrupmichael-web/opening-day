// Player settings, saved in localStorage when it's available (private windows and
// file:// pages may refuse; the game then just forgets them on reload).
//   crt          'off' | 'low' | 'full'   (Low by default on phones)
//   reducedMotion  true turns off shakes, wobble and the background's drift
//   music, sfx     volume, 0 to 1 in steps of 0.1

const KEY = 'opening-day:settings';

function defaults() {
  const phone = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { crt: phone ? 'low' : 'full', reducedMotion: reduce, music: 0.6, sfx: 0.8 };
}

const clamp01 = (v) => Math.round(Math.max(0, Math.min(1, Number(v) || 0)) * 10) / 10;

function clean(s) {
  const d = defaults();
  return {
    crt: ['off', 'low', 'full'].includes(s?.crt) ? s.crt : d.crt,
    reducedMotion: typeof s?.reducedMotion === 'boolean' ? s.reducedMotion : d.reducedMotion,
    music: s?.music == null ? d.music : clamp01(s.music),
    sfx: s?.sfx == null ? d.sfx : clamp01(s.sfx),
  };
}

export function loadSettings() {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return clean(null);
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage refused: keep the settings for this visit only.
  }
}

/** Applies a settings tap: ('crt', 'low'), ('motion', 'reduced'), ('music', '+')... */
export function change(s, what, value) {
  const next = { ...s };
  if (what === 'crt') next.crt = value;
  else if (what === 'motion') next.reducedMotion = value === 'reduced';
  else if (what === 'music' || what === 'sfx') next[what] = clamp01(s[what] + (value === '+' ? 0.1 : -0.1));
  return clean(next);
}
