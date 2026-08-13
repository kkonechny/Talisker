// Constants and pure helpers shared by the level scene (js/scenes.js) and the
// boss scene (js/bossScene.js). Everything here was byte-identical in both
// files before it moved; nothing in this module knows which scene is calling.
//
// No `window`/`document`/`fetch` references — must import cleanly in Node.
// (`dropActionInputs` only touches the input object's own methods.)

import { comboMultiplier } from './scoring.js';

/** Talisker's hitbox. The 24x16 sprite is drawn 2px up and left of it. */
export const PLAYER_W = 20;
export const PLAYER_H = 14;
export const SPRITE_DX = -2;
export const SPRITE_DY = -2;

export const POUNCE_TIME = 0.45;
export const POUNCE_MIN_AIR = 0.08; // ignore the launch frame when checking "landed"
export const INVULN_TIME = 1;
export const FLOP_TIME = 1.1;

/** Seconds per frame for the cat's looping animations. */
export const ANIM_FRAME_TIME = {
  cat_idle: 0.55,
  cat_run: 0.09,
  cat_wiggle: 0.12,
};

/** Tiny seeded PRNG so per-scene randomness is deterministic. */
export function mulberry32(seed) {
  let a = (seed + 0x6d2b79f5) >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** "x2!" / "x1.5!" — labelled from the same multiplier that scores the catch. */
export function comboLabel(combo) {
  const multiplier = comboMultiplier(combo);
  const text = Number.isInteger(multiplier) ? String(multiplier) : multiplier.toFixed(1);
  return `x${text}!`;
}

/**
 * Drop any latched jump/pounce press that no branch will act on this frame.
 * `justPressed` latches until consumed, so without this a press made during a
 * pounce, flop, card or pause would replay later — even in the next scene.
 */
export function dropActionInputs(input) {
  if (!input) return;
  input.consume('jump');
  input.consume('pounce');
}

/** Floating score popups drift up and fade over 0.9s. Returns the survivors. */
export function stepPopups(popups, dt) {
  for (const p of popups) {
    p.y -= 18 * dt;
    p.life -= dt / 0.9;
  }
  return popups.filter((p) => p.life > 0);
}

/** Catch sparkles arc under gravity for 0.3s. Returns the survivors. */
export function stepSparkles(sparkles, dt) {
  for (const s of sparkles) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 220 * dt;
    s.life -= dt;
  }
  return sparkles.filter((s) => s.life > 0);
}
