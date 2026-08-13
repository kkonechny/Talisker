import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PALETTE,
  SPRITES,
  spriteSize,
  frameIndex,
  frameCacheKey,
} from '../js/sprites.js';

// name -> [frameCount, width, height] as specified by the sprite inventory.
const EXPECTED = {
  cat_idle: [2, 24, 16],
  cat_run: [4, 24, 16],
  cat_jump: [1, 24, 16],
  cat_pounce: [1, 24, 16],
  cat_flop: [1, 24, 16],
  cat_wiggle: [2, 24, 16],
  cat_victory: [1, 24, 16],
  reflection: [2, 6, 6],
  string: [1, 10, 6],
  bill: [1, 12, 7],
  gull: [2, 12, 10],
  crow: [2, 12, 10],
  raccoon: [2, 16, 10],
  cart: [1, 16, 12],
};

test('palette has 16 entries and a transparent index 0', () => {
  assert.equal(PALETTE.length, 16);
  assert.equal(PALETTE[0], null);
  for (let i = 1; i < PALETTE.length; i++) {
    assert.match(PALETTE[i], /^#[0-9a-f]{6}$/, `palette[${i}]`);
  }
});

test('sprite inventory matches the spec exactly', () => {
  assert.deepEqual(Object.keys(SPRITES).sort(), Object.keys(EXPECTED).sort());
});

for (const [name, [frames, w, h]] of Object.entries(EXPECTED)) {
  test(`${name}: ${frames} frame(s) of ${w}x${h}, all rows well formed`, () => {
    assert.equal(SPRITES[name].length, frames);
    assert.deepEqual(spriteSize(name), { w, h });

    SPRITES[name].forEach((rows, f) => {
      assert.equal(rows.length, h, `${name}[${f}] row count`);
      rows.forEach((row, y) => {
        assert.equal(row.length, w, `${name}[${f}] row ${y} width`);
        for (const ch of row) {
          if (ch === '.') continue;
          const index = parseInt(ch, 16);
          assert.ok(
            Number.isInteger(index) && index >= 0 && index < 16,
            `${name}[${f}] row ${y}: "${ch}" is not a palette index`,
          );
        }
      });
    });
  });
}

test('unknown sprites throw a neutral, non-drawSprite-specific error', () => {
  for (const fn of [
    () => spriteSize('nope'),
    () => frameIndex('nope', 0),
    () => frameCacheKey('nope', 0),
  ]) {
    assert.throws(fn, (err) => {
      assert.match(err.message, /^sprites: unknown sprite "nope"$/);
      return true;
    });
  }
});

// A caller passing a free-running animation counter must not grow the frame
// cache without bound: equivalent frames have to collapse onto one cache key.
test('frameIndex wraps any counter value into a valid index', () => {
  for (const [name, [frames]] of Object.entries(EXPECTED)) {
    for (let f = -50; f <= 50; f++) {
      const i = frameIndex(name, f);
      assert.ok(
        Number.isInteger(i) && i >= 0 && i < frames,
        `${name} frame ${f} -> ${i} out of range`,
      );
    }
    assert.equal(frameIndex(name, 0), 0);
    assert.equal(frameIndex(name, frames), 0);
    assert.equal(frameIndex(name, -frames), 0);
    assert.equal(frameIndex(name, 1 % frames), frameIndex(name, 2 * frames + 1));
    // fractional counters (dt-driven) floor rather than blowing up
    assert.equal(frameIndex(name, 1.9 % frames), frameIndex(name, Math.floor(1.9) % frames));
    // non-finite input degrades to frame 0 instead of producing NaN
    assert.equal(frameIndex(name, NaN), 0);
    assert.equal(frameIndex(name, Infinity), 0);
  }
});

test('frameCacheKey collapses equivalent frames onto one key', () => {
  for (const [name, [frames]] of Object.entries(EXPECTED)) {
    assert.equal(frameCacheKey(name, 0), frameCacheKey(name, frames));
    assert.equal(frameCacheKey(name, 1), frameCacheKey(name, 2 * frames + 1));
    assert.equal(frameCacheKey(name, -1), frameCacheKey(name, frames - 1));

    // flip stays part of the identity
    assert.notEqual(frameCacheKey(name, 0, false), frameCacheKey(name, 0, true));
    assert.equal(frameCacheKey(name, 0, true), frameCacheKey(name, frames, true));

    // 1000 counter ticks must only ever produce `frames` distinct keys per flip
    const keys = new Set();
    for (let f = 0; f < 1000; f++) {
      keys.add(frameCacheKey(name, f, false));
      keys.add(frameCacheKey(name, f, true));
    }
    assert.equal(keys.size, frames * 2, `${name} cache key count`);
  }
});

test('frameCacheKey and frameData agree on the wrapped frame', () => {
  for (const [name, [frames]] of Object.entries(EXPECTED)) {
    for (let f = -20; f <= 20; f++) {
      const index = frameIndex(name, f);
      assert.equal(frameCacheKey(name, f), `${name}|${index}|0`);
      // the key identifies the exact row data that would be baked
      assert.equal(SPRITES[name][index], SPRITES[name][f % frames < 0 ? (f % frames) + frames : f % frames]);
    }
  }
});
