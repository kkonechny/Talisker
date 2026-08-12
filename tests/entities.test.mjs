import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createReflection,
  createString,
  createBill,
  createHazard,
  HAZARD_DAMAGE,
  STRING_REFILL,
} from '../js/entities.js';

const rng = () => 0.5;
const farPlayer = { x: 1000, y: 1000, w: 8, h: 8 };

function center(e) {
  return { x: e.x + e.w / 2, y: e.y + e.h / 2 };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

test('reflection stays put-ish when the player is far away', () => {
  const r = createReflection(100, 100);
  const start = center(r);
  const dt = 1 / 60;
  for (let i = 0; i < 60; i++) r.update(dt, { player: farPlayer, rng });
  const end = center(r);
  // Idle drift is a slow ~4px-radius circle (one revolution every ~3s), so a
  // 1s window covers ~1/3 of the circle; the net displacement is small
  // relative to a flee (90px/s) but is not literally sub-2px given that
  // geometry. See task-4-report.md for the reasoning behind this bound.
  const moved = dist(start, end);
  assert.ok(moved < 8, `expected small idle drift, got ${moved}`);
});

test('reflection flees directly away from a nearby player', () => {
  const r = createReflection(100, 100);
  const player = { x: 94, y: 100, w: 4, h: 4 }; // within the 48px trigger radius
  const playerCenter = { x: player.x + player.w / 2, y: player.y + player.h / 2 };
  const startDist = dist(center(r), playerCenter);
  const dt = 1 / 60;
  for (let i = 0; i < 30; i++) r.update(dt, { player, rng }); // 0.5s
  const endDist = dist(center(r), playerCenter);
  assert.ok(endDist > startDist, `expected reflection to move away, start=${startDist} end=${endDist}`);
});

test('reflection never strays more than homeR from home, even cornered', () => {
  const homeR = 40;
  const r = createReflection(100, 100, homeR);
  const home = { x: 100, y: 100 };
  const player = { x: 96, y: 100, w: 4, h: 4 }; // parked right next to the reflection
  const dt = 1 / 60;
  for (let i = 0; i < 600; i++) { // 10s
    r.update(dt, { player, rng });
    const d = dist(center(r), home);
    assert.ok(d <= homeR + 1e-6, `home distance ${d} exceeded homeR ${homeR} at step ${i}`);
  }
});

test('hazard patrols horizontally and reverses direction at its bounds', () => {
  const h = createHazard('cart', 0, 50, 0, 20);
  const dt = 1 / 60;
  let sawForward = false;
  let sawBackward = false;
  let prevX = h.x;
  for (let i = 0; i < 600; i++) { // 10s, several back-and-forth cycles
    h.update(dt, { player: farPlayer, rng });
    if (h.x > prevX) sawForward = true;
    if (h.x < prevX) sawBackward = true;
    prevX = h.x;
    assert.ok(h.x >= -1e-6 && h.x <= 20 + 1e-6, `x ${h.x} left patrol bounds`);
  }
  assert.ok(sawForward && sawBackward, 'expected hazard to travel both directions');
});

test('bill bobs vertically (sine, 2s period, 3px amplitude) but never moves in x', () => {
  const b = createBill(50, 80);
  const startX = b.x;
  const dt = 1 / 60;
  let sawAbove = false;
  let sawBelow = false;
  for (let i = 0; i < 120; i++) { // 2s = one full period
    b.update(dt, { player: farPlayer, rng });
    assert.equal(b.x, startX);
    if (b.y > 80) sawAbove = true;
    if (b.y < 80) sawBelow = true;
  }
  assert.ok(sawAbove && sawBelow, 'expected bill to bob both above and below its spawn y');
  assert.ok(Math.abs(b.y - 80) <= 3 + 1e-6, 'bob amplitude should not exceed 3px');
});

test('string is a static 10x6 pickup that never moves', () => {
  const s = createString(30, 40);
  assert.equal(s.type, 'string');
  assert.equal(s.w, 10);
  assert.equal(s.h, 6);
  assert.equal(s.alive, true);
  const dt = 1 / 60;
  for (let i = 0; i < 60; i++) s.update(dt, { player: farPlayer, rng });
  assert.equal(s.x, 30);
  assert.equal(s.y, 40);
});

test('sizes and types match the brief exactly', () => {
  const r = createReflection(0, 0);
  assert.equal(r.type, 'reflection');
  assert.equal(r.w, 6);
  assert.equal(r.h, 6);
  assert.equal(r.alive, true);

  const b = createBill(0, 0);
  assert.equal(b.type, 'bill');
  assert.equal(b.w, 12);
  assert.equal(b.h, 7);

  const gull = createHazard('gull', 0, 0, 0, 10);
  const crow = createHazard('crow', 0, 0, 0, 10);
  const raccoon = createHazard('raccoon', 0, 0, 0, 10);
  const cart = createHazard('cart', 0, 0, 0, 10);
  assert.equal(gull.w, 12); assert.equal(gull.h, 10);
  assert.equal(crow.w, 12); assert.equal(crow.h, 10);
  assert.equal(raccoon.w, 16); assert.equal(raccoon.h, 10);
  assert.equal(cart.w, 16); assert.equal(cart.h, 12);
});

test('gull/crow vertical bob does not affect patrol x logic', () => {
  const g1 = createHazard('gull', 0, 50, 0, 40);
  const g2 = createHazard('crow', 0, 50, 0, 40);
  const dt = 1 / 60;
  for (let i = 0; i < 30; i++) {
    g1.update(dt, { player: farPlayer, rng });
    g2.update(dt, { player: farPlayer, rng });
  }
  // Same patrol speed/bounds as a non-bobbing hazard covering the same time.
  const cart = createHazard('cart', 0, 50, 0, 40);
  for (let i = 0; i < 30; i++) cart.update(dt, { player: farPlayer, rng });
  assert.ok(Math.abs(g1.x - cart.x) < 1e-9);
  assert.ok(Math.abs(g2.x - cart.x) < 1e-9);
  assert.ok(Math.abs(g1.y - 50) <= 6 + 1e-6);
});

test('exported constants match the brief exactly', () => {
  assert.equal(HAZARD_DAMAGE, 20);
  assert.equal(STRING_REFILL, 25);
});
