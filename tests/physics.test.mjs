import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepBody, aabbOverlap, GRAVITY, MAX_FALL } from '../js/physics.js';

const ground = { x: 0, y: 100, w: 320, h: 16 };

test('gravity accelerates a falling body, clamped to MAX_FALL', () => {
  const b = { x: 10, y: 10, w: 8, h: 8, vx: 0, vy: 0, onGround: false };
  stepBody(b, 1 / 60, []);
  assert.ok(b.vy > 0 && b.vy <= GRAVITY / 60 + 1e-9);
  for (let i = 0; i < 600; i++) stepBody(b, 1 / 60, []);
  assert.equal(b.vy, MAX_FALL);
});

test('body lands on a solid: onGround true, vy zeroed, rests on top', () => {
  const b = { x: 10, y: 80, w: 8, h: 8, vx: 0, vy: 0, onGround: false };
  for (let i = 0; i < 120; i++) stepBody(b, 1 / 60, [ground]);
  assert.equal(b.onGround, true);
  assert.equal(b.vy, 0);
  assert.equal(b.y, ground.y - b.h);
});

test('horizontal motion is blocked by a wall', () => {
  const wall = { x: 40, y: 0, w: 16, h: 200 };
  const b = { x: 10, y: 92 - 8, w: 8, h: 8, vx: 200, vy: 0, onGround: true };
  for (let i = 0; i < 60; i++) stepBody(b, 1 / 60, [ground, wall]);
  assert.equal(b.x, wall.x - b.w);
  assert.equal(b.vx, 0);
});

test('horizontal motion resolves against the nearest of two overlapping walls', () => {
  const wallA = { x: 40, y: 0, w: 20, h: 200 };
  const wallB = { x: 35, y: 0, w: 10, h: 200 };
  // Starting close enough that a single step's integration lands the body
  // inside BOTH wall tiles' overlap zones at once, so resolving against the
  // farther solid (A) must not skip resolving against the nearer one (B).
  const b = { x: 30, y: 92 - 8, w: 8, h: 8, vx: 200, vy: 0, onGround: true };
  stepBody(b, 1 / 60, [ground, wallA, wallB]);
  assert.equal(b.x, wallB.x - b.w);
  assert.equal(b.vx, 0);
  assert.ok(!aabbOverlap(b, wallA));
  assert.ok(!aabbOverlap(b, wallB));
});

test('aabbOverlap detects overlap and non-overlap', () => {
  assert.ok(aabbOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }));
  assert.ok(!aabbOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 5, h: 5 }));
});
