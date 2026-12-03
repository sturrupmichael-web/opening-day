// All sound is synthesized with Web Audio (no audio files).
//   Sound effects: a blip per scoring step that rises a semitone each time, a ka-ching
//   on ×Thrill, and a park sound per land when one of its rides scores.
//   Music: a band-organ waltz (oom-pah-pah bass and chords under a pipe melody) with a
//   slow "tape wobble" on the pitch. Its mood follows the day: calm in menus, brighter
//   on Weekends, minor and heavier on Boss Events, faster on the last Showtime.
// Nothing plays until the first tap or key (browsers require a gesture).

let ctx = null;
let muted = false;
let sfxVolume = 0.8;
let musicVolume = 0.6;
let sfxBus = null;
let musicBus = null;
let wobble = null; // tape wobble: an LFO in cents, shared by every music voice
let noise = null;

export function unlockAudio() {
  if (ctx || typeof AudioContext === 'undefined') return;
  try {
    ctx = new AudioContext();
  } catch {
    ctx = null;
    return;
  }
  sfxBus = ctx.createGain();
  musicBus = ctx.createGain();
  sfxBus.connect(ctx.destination);
  musicBus.connect(ctx.destination);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.35;
  wobble = ctx.createGain();
  wobble.gain.value = 9;
  lfo.connect(wobble);
  lfo.start();
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  let seed = 1;
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 16807) % 2147483647;
    d[i] = seed / 1073741823.5 - 1;
  }
  applyVolumes();
}

function applyVolumes() {
  if (!ctx) return;
  sfxBus.gain.value = muted ? 0 : sfxVolume;
  musicBus.gain.value = muted ? 0 : musicVolume * 0.5;
}

/** Volumes from Settings, 0 to 1. */
export function setVolumes(music, sfx) {
  musicVolume = music;
  sfxVolume = sfx;
  applyVolumes();
}

export function setMuted(m) {
  muted = m;
  applyVolumes();
}
export const isMuted = () => muted;

// ---------- sound effects ----------

function blip(freq, dur = 0.07, type = 'square', gain = 0.06, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(sfxBus);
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

function noiseBurst(t, dur, filter, from, to, gain) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/** A short park sound for a ride of `land` scoring. */
export function rideSound(land) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (land === 'thrill') {
    // Coaster whoosh: a rising sweep.
    noiseBurst(t, 0.22, 'bandpass', 400, 2400, 0.09);
  } else if (land === 'splash') {
    // Splash: a falling burst of filtered noise.
    noiseBurst(t, 0.28, 'lowpass', 2600, 300, 0.12);
  } else if (land === 'story') {
    // Music-box chime: a bell with an inharmonic partial.
    blip(1568, 0.35, 'sine', 0.04);
    blip(1568 * 2.76, 0.18, 'sine', 0.012);
  } else if (land === 'midnight') {
    // Spooky glide down.
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(330, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    osc.connect(g).connect(sfxBus);
    osc.start(t);
    osc.stop(t + 0.36);
  }
}

// ---------- music ----------

// Moods: tempo (beats per minute), key (MIDI root), minor or not, melody octave shift.
const MOODS = {
  calm: { bpm: 96, root: 60, minor: false, lift: 0 },
  weekday: { bpm: 116, root: 60, minor: false, lift: 0 },
  weekend: { bpm: 126, root: 62, minor: false, lift: 12 },
  boss: { bpm: 104, root: 57, minor: true, lift: 0 },
  urgent: { bpm: 150, root: 57, minor: true, lift: 12 },
  won: { bpm: 132, root: 65, minor: false, lift: 12 },
  lost: null,
};
// Eight bars of 3/4: chord per bar as scale degrees (0 = I, 3 = IV, 4 = V).
const PROGRESSION = [0, 0, 3, 0, 4, 4, 0, 0];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 11];
// Melody per bar: three beats, each a chord-tone index (0 root, 1 third, 2 fifth, 3 octave)
// or null for a rest; a few bars split beat 3 into two eighths.
const TUNE = [
  [2, 1, 2],
  [3, 2, null],
  [2, 1, [0, 1]],
  [2, null, 2],
  [1, 2, 3],
  [2, 1, [0, 2]],
  [1, 0, 2],
  [0, null, null],
];

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

function chordNotes(m, degree) {
  const scale = m.minor ? MINOR : MAJOR;
  const at = (k) => m.root + scale[k % 7] + 12 * Math.floor(k / 7);
  return [at(degree), at(degree + 2), at(degree + 4), at(degree + 7)];
}

/** One organ note: a square plus a triangle an octave up, through the tape wobble. */
function voice(midi, t, dur, gain, kind = 'organ') {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.setValueAtTime(gain, t + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = kind === 'bass' ? 900 : 2600;
  g.connect(lp).connect(musicBus);
  const parts = kind === 'bass' ? [['triangle', 0, 1]] : [['square', 0, 0.5], ['triangle', 12, 0.7]];
  for (const [type, up, level] of parts) {
    const osc = ctx.createOscillator();
    const lvl = ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz(midi + up);
    wobble.connect(osc.detune);
    lvl.gain.value = level;
    osc.connect(lvl).connect(g);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

let mood = null;
let nextBeat = 0; // audio time of the next beat to schedule
let beatIndex = 0;
let lastBeat = -1;
const beatTimes = [];

/** Keeps the music scheduled about a fifth of a second ahead. Call every frame. */
export function music(wanted) {
  if (!ctx) return;
  if (wanted !== mood) {
    // Change at the next bar line (or start now if nothing is playing).
    const playing = mood && MOODS[mood];
    if (!playing || beatIndex % 3 === 0) {
      mood = wanted;
      if (!playing) {
        nextBeat = ctx.currentTime + 0.05;
        beatIndex = 0;
      }
    }
  }
  const m = MOODS[mood];
  if (!m) return;
  while (nextBeat < ctx.currentTime + 0.2) {
    const spb = 60 / m.bpm;
    const bar = Math.floor(beatIndex / 3) % PROGRESSION.length;
    const b = beatIndex % 3;
    const chord = chordNotes(m, PROGRESSION[bar]);
    if (b === 0) voice(chord[0] - 24, nextBeat, spb * 0.9, 0.16, 'bass');
    else for (const n of chord.slice(0, 3)) voice(n - 12, nextBeat, spb * 0.35, 0.035);
    const mel = TUNE[bar][b];
    const lift = 12 + m.lift;
    if (Array.isArray(mel)) {
      voice(chord[mel[0]] + lift, nextBeat, spb * 0.45, 0.05);
      voice(chord[mel[1]] + lift, nextBeat + spb / 2, spb * 0.45, 0.05);
    } else if (mel != null) voice(chord[mel] + lift, nextBeat, spb * 0.85, 0.05);
    beatTimes.push(nextBeat);
    if (beatTimes.length > 8) beatTimes.shift();
    nextBeat += spb;
    beatIndex += 1;
    if (beatIndex % 3 === 0 && wanted !== mood) {
      mood = wanted;
      if (!MOODS[mood]) return;
    }
  }
}

/** 0 to 1, peaking on each beat of the music (drives the background's pulse). */
export function beat() {
  if (!ctx || !mood || !MOODS[mood] || muted || musicVolume <= 0) return 0;
  const now = ctx.currentTime;
  for (let i = beatTimes.length - 1; i >= 0; i--) {
    if (beatTimes[i] <= now) {
      lastBeat = beatTimes[i];
      break;
    }
  }
  return lastBeat < 0 ? 0 : Math.exp(-(now - lastBeat) * 6);
}
