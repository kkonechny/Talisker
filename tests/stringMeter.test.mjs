import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMeter } from '../js/stringMeter.js';

test('meter starts at 100 and is not empty', () => {
  const m = createMeter();
  assert.equal(m.value, 100);
  assert.ok(!m.isEmpty());
});

test('tick drains at 1.5 units per second', () => {
  const m = createMeter();
  for (let i = 0; i < 60; i++) m.tick(1 / 60); // 1 second
  assert.ok(Math.abs(m.value - 98.5) < 1e-9);
});

test('damage and refill clamp within 0..100', () => {
  const m = createMeter();
  m.damage(1000);
  assert.equal(m.value, 0);
  m.refill(1000);
  assert.equal(m.value, 100);
});

test('isEmpty flips true at 0 and false again after refill', () => {
  const m = createMeter();
  m.damage(100);
  assert.ok(m.isEmpty());
  m.refill(1);
  assert.ok(!m.isEmpty());
});

test('draining ticks clamp at 0 and isEmpty becomes true', () => {
  const m = createMeter();
  for (let i = 0; i < 60 * 100; i++) m.tick(1 / 60); // 100s, far more than 100/1.5s needed
  assert.equal(m.value, 0);
  assert.ok(m.isEmpty());
});
