import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE, SPRITES, spriteSize } from '../js/sprites.js';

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

test('spriteSize rejects unknown sprites', () => {
  assert.throws(() => spriteSize('nope'), /unknown sprite/);
});
