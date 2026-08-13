import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScore, rankTitle, comboMultiplier, bossBonus } from '../js/scoring.js';

test('single catch scores 100', () => {
  const s = createScore();
  s.addCatch();
  assert.equal(s.points, 100);
  assert.equal(s.combo, 1);
});

test('combo multiplies consecutive catches', () => {
  const s = createScore();
  s.addCatch(); s.addCatch(); s.addCatch();
  assert.equal(s.points, 100 + 150 + 200);
  assert.equal(s.combo, 3);
});

test('combo multiplier caps at 4x (8 rapid catches)', () => {
  const s = createScore();
  for (let i = 0; i < 8; i++) s.addCatch();
  // 100,150,200,250,300,350,400,400 (7th & 8th hit the 4x cap)
  assert.equal(s.points, 100 + 150 + 200 + 250 + 300 + 350 + 400 + 400);
  assert.equal(s.combo, 8);
});

test('comboMultiplier ramps 1x, 1.5x, 2x ... and caps at 4x', () => {
  assert.equal(comboMultiplier(0), 1); // no catches yet still reads as 1x
  assert.equal(comboMultiplier(1), 1);
  assert.equal(comboMultiplier(2), 1.5);
  assert.equal(comboMultiplier(3), 2);
  assert.equal(comboMultiplier(7), 4);
  assert.equal(comboMultiplier(8), 4);
  assert.equal(comboMultiplier(99), 4);
});

test('comboMultiplier is the multiplier addCatch actually pays out', () => {
  // The HUD labels the combo popup with comboMultiplier(); if it ever drifted
  // from the scoring math the player would be told the wrong number.
  const s = createScore();
  for (let combo = 1; combo <= 8; combo++) {
    const before = s.points;
    s.addCatch();
    assert.equal(s.combo, combo);
    assert.equal(s.points - before, 100 * comboMultiplier(combo), `catch #${combo}`);
  }
});

test('combo expires after more than 4s without a catch', () => {
  const s = createScore();
  s.addCatch();
  assert.equal(s.points, 100);
  for (let i = 0; i < 5 * 60; i++) s.tick(1 / 60); // 5s of ticking, window is 4s
  assert.equal(s.combo, 0);
  s.addCatch();
  assert.equal(s.points, 200); // restarted at combo=1 (100), not combo=2 (150)
  assert.equal(s.combo, 1);
});

test('combo survives ticking within the 4s window', () => {
  const s = createScore();
  s.addCatch();
  for (let i = 0; i < 3 * 60; i++) s.tick(1 / 60); // 3s < 4s window
  s.addCatch();
  assert.equal(s.points, 100 + 150);
  assert.equal(s.combo, 2);
});

test('bill grants 500 and opens 10s double window', () => {
  const s = createScore();
  s.addBill();
  assert.equal(s.points, 500);
  assert.ok(s.doubleActive());
  s.addCatch();
  assert.equal(s.points, 700);
  for (let i = 0; i < 11 * 60; i++) s.tick(1 / 60);
  assert.ok(!s.doubleActive());
});

test('bill does not touch combo', () => {
  const s = createScore();
  s.addCatch(); // combo = 1
  s.addBill();
  assert.equal(s.combo, 1);
  s.addCatch();
  assert.equal(s.combo, 2);
});

test('flop subtracts 250, floors score at 0, and resets combo', () => {
  const s = createScore();
  s.addCatch(); // 100
  assert.equal(s.combo, 1);
  s.addFlop();
  assert.equal(s.points, 0); // 100 - 250 would be negative, floors at 0
  assert.equal(s.combo, 0);
});

test('flop cannot drive points negative from a zero balance', () => {
  const s = createScore();
  s.addFlop();
  assert.equal(s.points, 0);
});

test('boss bonus is 1000 x (levelIndex + 1)', () => {
  const s = createScore();
  s.addBossBonus(0);
  assert.equal(s.points, 1000);
  s.addBossBonus(2);
  assert.equal(s.points, 1000 + 3000);
});

test('bossBonus() is the exact amount addBossBonus() pays', () => {
  // The boss scene's victory card displays bossBonus(levelIndex); if the payout
  // and the formula ever drift, the card lies to the player.
  assert.equal(bossBonus(0), 1000);
  assert.equal(bossBonus(1), 2000);
  assert.equal(bossBonus(2), 3000);
  for (const levelIndex of [0, 1, 2]) {
    const s = createScore();
    const before = s.points;
    s.addBossBonus(levelIndex);
    assert.equal(s.points - before, bossBonus(levelIndex));
  }
});

test('time bonus is 10 x secondsRemaining, floored at 0', () => {
  const s = createScore();
  s.addTimeBonus(12);
  assert.equal(s.points, 120);
  s.addTimeBonus(-5);
  assert.equal(s.points, 120); // negative remaining contributes nothing
});

test('rank titles are exact', () => {
  assert.equal(rankTitle(0), 'Ceiling Marshall');
  assert.equal(rankTitle(1), 'Deputy of Reflections');
  assert.equal(rankTitle(2), 'Sparkle Cadet');
  assert.equal(rankTitle(3), '');
  assert.equal(rankTitle(5), '');
});
