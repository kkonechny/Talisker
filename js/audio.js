// WebAudio chiptune sfx. Browser-only (uses AudioContext/localStorage) —
// exempt from the pure-logic "no window/document" rule, like engine.js and
// input.js. Nothing here runs at import time: the AudioContext is created
// lazily on first play()/unlock() so importing this module can never throw
// outside a browser (and never fights the mobile autoplay gate before a
// user gesture has happened).
//
// createAudio() -> { play(name), toggleMute(), muted, unlock() }
//
// Sound design: every sfx is a small function that schedules oscillator
// (square/triangle) and/or filtered-noise envelopes against a shared master
// gain (~0.3, to avoid clipping when a few sounds overlap). Everything is
// short (<=0.4s) except `contain` and `fanfare` (<=1.2s), which are the two
// "big moment" stingers.

const STORAGE_KEY = 'talisker_muted';
const MASTER_GAIN = 0.3;

// A few named pitches (Hz), just so the sfx below read like music instead of
// magic numbers.
const C4 = 261.63;
const G4 = 392.0;
const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880.0;
const C6 = 1046.5;
const E6 = 1318.51;
const G6 = 1567.98;

/**
 * Schedules one oscillator with a short attack/decay envelope.
 * `freqEnd` (optional) makes the pitch glide across the note — used for the
 * jump chirp, pounce swoop and the flop's sad trombone slide.
 */
function tone(ctx, dest, { freq, freqEnd = null, type = 'square', start = 0, duration = 0.15, gain = 0.5 }) {
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, freq), t0);
  if (freqEnd !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + duration);
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.015, duration / 4));
  g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(g);
  g.connect(dest);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Short filtered noise burst — percussion (thumps, hits, crashes). */
function noise(ctx, dest, { start = 0, duration = 0.15, gain = 0.4, filterFreq = 1200 }) {
  const t0 = ctx.currentTime + start;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

// Each entry: (ctx, dest) -> schedules its sound. Keep these declarative and
// short; the two helpers above do all the actual node wiring.
const SFX = {
  // Quick upward chirp — leaving the ground.
  jump(ctx, dest) {
    tone(ctx, dest, { freq: 320, freqEnd: 640, type: 'square', duration: 0.12, gain: 0.35 });
  },

  // A lunge: fast rising sweep with a touch of noise "whoosh" under it.
  pounce(ctx, dest) {
    tone(ctx, dest, { freq: 260, freqEnd: 720, type: 'square', duration: 0.14, gain: 0.35 });
    noise(ctx, dest, { duration: 0.1, gain: 0.12, filterFreq: 2200 });
  },

  // Two-note ascending "ding" — a reflection caught.
  catch(ctx, dest) {
    tone(ctx, dest, { freq: C5, type: 'triangle', start: 0, duration: 0.09, gain: 0.4 });
    tone(ctx, dest, { freq: E5, type: 'triangle', start: 0.07, duration: 0.12, gain: 0.4 });
  },

  // Single bright high blip — string pickup.
  string(ctx, dest) {
    tone(ctx, dest, { freq: C6, type: 'triangle', duration: 0.08, gain: 0.35 });
    tone(ctx, dest, { freq: G6, type: 'triangle', start: 0.05, duration: 0.09, gain: 0.22 });
  },

  // Brighter two-note chime — the "DOUBLE!" bill bonus.
  bill(ctx, dest) {
    tone(ctx, dest, { freq: E6, type: 'triangle', start: 0, duration: 0.09, gain: 0.4 });
    tone(ctx, dest, { freq: G6, type: 'triangle', start: 0.06, duration: 0.14, gain: 0.4 });
  },

  // Noise thump + descending tone — taking hazard/beam damage.
  hurt(ctx, dest) {
    noise(ctx, dest, { duration: 0.12, gain: 0.35, filterFreq: 900 });
    tone(ctx, dest, { freq: 420, freqEnd: 160, type: 'square', duration: 0.18, gain: 0.3 });
  },

  // Sad trombone slide — falling into a gap / meter empties.
  flop(ctx, dest) {
    tone(ctx, dest, { freq: 300, freqEnd: 70, type: 'square', duration: 0.35, gain: 0.32 });
  },

  // Dramatic swell + hit — boss intro banner. Trimmed so the whole thing
  // (including the noise tail's stop() at start+duration+0.02) lands at or
  // under the 0.4s short-sfx budget.
  banner(ctx, dest) {
    tone(ctx, dest, { freq: 110, freqEnd: 220, type: 'triangle', duration: 0.3, gain: 0.3 });
    noise(ctx, dest, { start: 0.22, duration: 0.14, gain: 0.3, filterFreq: 1500 });
  },

  // Punchy thump — landing a pounce hit on the boss.
  hit(ctx, dest) {
    noise(ctx, dest, { duration: 0.09, gain: 0.4, filterFreq: 1800 });
    tone(ctx, dest, { freq: 500, freqEnd: 220, type: 'square', duration: 0.12, gain: 0.35 });
  },

  // Descending 4-note arpeggio + a metallic "clink" — the boss is contained.
  contain(ctx, dest) {
    const notes = [G5, E5, C5, G4];
    notes.forEach((freq, i) => {
      tone(ctx, dest, { freq, type: 'square', start: i * 0.11, duration: 0.14, gain: 0.32 });
    });
    // The clink: a short, quickly-decaying high triangle ping.
    tone(ctx, dest, { freq: 2100, freqEnd: 1400, type: 'triangle', start: 0.5, duration: 0.22, gain: 0.28 });
    noise(ctx, dest, { start: 0.5, duration: 0.05, gain: 0.15, filterFreq: 4000 });
  },

  // Triumphant 4-note major arpeggio.
  fanfare(ctx, dest) {
    const notes = [C5, E5, G5, C6];
    notes.forEach((freq, i) => {
      tone(ctx, dest, { freq, type: 'square', start: i * 0.12, duration: 0.22, gain: 0.34 });
    });
  },

  // Bright rising 3-note motif — title screen sting. Wired to the title
  // scene's enter() (see menuScenes.js).
  title(ctx, dest) {
    const notes = [C5, E5, G5];
    notes.forEach((freq, i) => {
      tone(ctx, dest, { freq, type: 'triangle', start: i * 0.1, duration: 0.25, gain: 0.3 });
    });
    tone(ctx, dest, { freq: C6, type: 'triangle', start: 0.32, duration: 0.4, gain: 0.32 });
  },
};

function readStoredMuted() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    // Private browsing / storage disabled — default to unmuted.
    return false;
  }
}

function writeStoredMuted(muted) {
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Nothing we can do if storage is unavailable; the in-memory flag still
    // works for the rest of the session.
  }
}

export function createAudio() {
  let ctx = null;
  let masterGain = null;
  let muted = readStoredMuted();

  function ensureContext() {
    if (ctx) return ctx;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioContextClass();
    masterGain = ctx.createGain();
    masterGain.gain.value = MASTER_GAIN;
    masterGain.connect(ctx.destination);
    return ctx;
  }

  /** Resume the AudioContext on a user gesture (mobile autoplay policy). */
  function unlock() {
    ensureContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function toggleMute() {
    muted = !muted;
    writeStoredMuted(muted);
    return muted;
  }

  function play(name) {
    if (muted) return;
    const fn = SFX[name];
    if (!fn) return;
    // Never create the context here, and never schedule against one that's
    // still suspended. unlock() (wired to the first pointerdown/keydown) is
    // the only thing allowed to create/resume the AudioContext, inside a
    // real user gesture. Before that gesture has happened, ctx is null —
    // creating it here (e.g. the boot-time title jingle) would make it
    // outside a gesture, which Chrome flags with an autoplay warning, and
    // scheduling against it would just queue the sound to burst out once
    // unlock() eventually resumes it (the title jingle landing late, right
    // on top of Level 1's first sfx). So: no context yet, or still
    // suspended -> skip the sound silently instead of create-and-queue.
    if (!ctx || ctx.state === 'suspended') return;
    fn(ctx, masterGain);
  }

  return {
    play,
    toggleMute,
    get muted() {
      return muted;
    },
    unlock,
  };
}

export default createAudio;
