// Synthesized sound with Web Audio (no audio files): one blip per scoring step that
// rises a semitone each time, and a ka-ching on ×Thrill. Placeholder for Milestone 4's
// full sound pass.

let ctx = null;
let muted = false;

export function unlockAudio() {
  if (ctx || typeof AudioContext === 'undefined') return;
  try {
    ctx = new AudioContext();
  } catch {
    ctx = null;
  }
}

export function setMuted(m) {
  muted = m;
}
export const isMuted = () => muted;

function blip(freq, dur = 0.07, type = 'square', gain = 0.06, when = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Scoring tick n (0, 1, 2, ...): rises a semitone each step. */
export function tick(n) {
  blip(330 * Math.pow(2, Math.min(n, 36) / 12));
}

export function kaChing() {
  blip(1320, 0.08, 'triangle', 0.08);
  blip(1760, 0.18, 'triangle', 0.08, 0.07);
}

export function thud() {
  blip(110, 0.12, 'sine', 0.1);
}

export function fanfare(won) {
  const notes = won ? [523, 659, 784, 1047] : [392, 330, 262];
  notes.forEach((f, i) => blip(f, 0.16, 'square', 0.05, i * 0.12));
}
