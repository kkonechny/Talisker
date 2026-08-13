// Locks the behaviour of the helpers both scenes now share, so the extraction
// out of scenes.js/bossScene.js can't quietly change how either scene feels.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_W,
  PLAYER_H,
  SPRITE_DX,
  SPRITE_DY,
  POUNCE_TIME,
  POUNCE_MIN_AIR,
  INVULN_TIME,
  FLOP_TIME,
  ANIM_FRAME_TIME,
  mulberry32,
  clamp,
  comboLabel,
  dropActionInputs,
  stepPopups,
  stepSparkles,
} from '../js/sceneShared.js';

test('shared player/timing constants keep their values', () => {
  assert.equal(PLAYER_W, 20);
  assert.equal(PLAYER_H, 14);
  assert.equal(SPRITE_DX, -2);
  assert.equal(SPRITE_DY, -2);
  assert.equal(POUNCE_TIME, 0.45);
  assert.equal(POUNCE_MIN_AIR, 0.08);
  assert.equal(INVULN_TIME, 1);
  assert.equal(FLOP_TIME, 1.1);
  assert.deepEqual(ANIM_FRAME_TIME, { cat_idle: 0.55, cat_run: 0.09, cat_wiggle: 0.12 });
});

test('mulberry32 is deterministic per seed and stays in [0, 1)', () => {
  const a = mulberry32(4);
  const b = mulberry32(4);
  const c = mulberry32(5);
  const seqA = Array.from({ length: 20 }, () => a());
  const seqB = Array.from({ length: 20 }, () => b());
  const seqC = Array.from({ length: 20 }, () => c());
  assert.deepEqual(seqA, seqB, 'same seed must replay identically');
  assert.notDeepEqual(seqA, seqC, 'different seeds must diverge');
  for (const v of seqA) assert.ok(v >= 0 && v < 1, `${v} out of range`);
});

test('clamp bounds both ways and passes through the middle', () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(clamp(4, 0, 10), 4);
});

test('comboLabel reads off the same multiplier that scores the catch', () => {
  assert.equal(comboLabel(0), 'x1!');
  assert.equal(comboLabel(1), 'x1!');
  assert.equal(comboLabel(2), 'x1.5!');
  assert.equal(comboLabel(3), 'x2!');
  assert.equal(comboLabel(99), 'x4!'); // capped
});

test('dropActionInputs consumes jump and pounce, never pause', () => {
  const consumed = [];
  dropActionInputs({ consume: (name) => consumed.push(name) });
  assert.deepEqual(consumed, ['jump', 'pounce']);
  assert.doesNotThrow(() => dropActionInputs(null));
  assert.doesNotThrow(() => dropActionInputs(undefined));
});

test('popups drift up at 18px/s and expire after 0.9s', () => {
  let popups = [{ text: '+100', x: 10, y: 100, life: 1, color: '#fff' }];
  popups = stepPopups(popups, 0.5);
  assert.equal(popups.length, 1);
  assert.ok(Math.abs(popups[0].y - (100 - 9)) < 1e-9);
  assert.ok(Math.abs(popups[0].life - (1 - 0.5 / 0.9)) < 1e-9);
  popups = stepPopups(popups, 0.5); // total 1s > 0.9s
  assert.deepEqual(popups, [], 'a dead popup is dropped');
});

test('sparkles arc under 220 gravity and expire on their 0.3s life', () => {
  let sparkles = [{ x: 0, y: 0, vx: 10, vy: -20, life: 0.3, color: '#fff' }];
  sparkles = stepSparkles(sparkles, 0.1);
  assert.equal(sparkles.length, 1);
  assert.ok(Math.abs(sparkles[0].x - 1) < 1e-9);
  assert.ok(Math.abs(sparkles[0].y - -2) < 1e-9);
  assert.ok(Math.abs(sparkles[0].vy - (-20 + 22)) < 1e-9);
  sparkles = stepSparkles(sparkles, 0.25); // total 0.35s > 0.3s
  assert.deepEqual(sparkles, [], 'a dead sparkle is dropped');
});
