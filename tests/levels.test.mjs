import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, GROUND_TOP, SPAWN_X, SCREEN_H } from '../js/levels.js';

const EXPECTED = [
  {
    name: 'Stanley Park Seawall',
    widthPx: 2400,
    parTime: 120,
    bossType: 'prism',
    minReflections: 20,
    strings: 8,
    bills: 1,
  },
  {
    name: 'Granville Island Market',
    widthPx: 2800,
    parTime: 130,
    bossType: 'disco',
    minReflections: 24,
    strings: 7,
    bills: 1,
  },
  {
    name: 'English Bay Sunset',
    widthPx: 3200,
    parTime: 140,
    bossType: 'glare',
    minReflections: 28,
    strings: 6,
    bills: 2,
  },
];

const PARALLAX_KINDS = new Set(['mountains', 'skyline', 'sea', 'trees', 'stalls']);
const HAZARD_KINDS = new Set(['gull', 'crow', 'raccoon', 'cart']);
const PLAYER_W = 20;
const PLAYER_H = 14;

// Physics-derived ceilings (JUMP_VY -320 / GRAVITY 900 gives ~57px of rise and
// ~78px of horizontal travel per jump). The brief's smoke-check limits.
const MAX_CLIMB = 64;
const MAX_GAP = 96;

function rectsHorizontalDistance(a, b) {
  if (a.x + a.w >= b.x && b.x + b.w >= a.x) return 0;
  return a.x > b.x ? a.x - (b.x + b.w) : b.x - (a.x + a.w);
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

test('LEVELS exports exactly three levels with the documented shape', () => {
  assert.ok(Array.isArray(LEVELS));
  assert.equal(LEVELS.length, 3);
  for (const level of LEVELS) {
    assert.equal(typeof level.name, 'string');
    assert.ok(level.name.length > 0);
    assert.equal(typeof level.subtitle, 'string');
    assert.ok(level.subtitle.length > 0);
    assert.equal(typeof level.widthPx, 'number');
    assert.equal(typeof level.parTime, 'number');
    assert.ok(Array.isArray(level.skyColors));
    assert.ok(level.skyColors.length >= 2);
    assert.ok(Array.isArray(level.parallax));
    assert.ok(Array.isArray(level.solids));
    assert.ok(Array.isArray(level.checkpoints));
    assert.ok(level.spawns && typeof level.spawns === 'object');
    assert.ok(Array.isArray(level.spawns.reflections));
    assert.ok(Array.isArray(level.spawns.strings));
    assert.ok(Array.isArray(level.spawns.bills));
    assert.ok(Array.isArray(level.spawns.hazards));
  }
});

test('level identities, widths, par times and boss types are exact', () => {
  LEVELS.forEach((level, i) => {
    const want = EXPECTED[i];
    assert.equal(level.name, want.name, `level ${i} name`);
    assert.equal(level.widthPx, want.widthPx, `level ${i} widthPx`);
    assert.equal(level.parTime, want.parTime, `level ${i} parTime`);
    assert.equal(level.bossType, want.bossType, `level ${i} bossType`);
  });
});

test('collectible counts match the design budget', () => {
  LEVELS.forEach((level, i) => {
    const want = EXPECTED[i];
    assert.ok(
      level.spawns.reflections.length >= want.minReflections,
      `level ${i} has ${level.spawns.reflections.length} reflections, want >= ${want.minReflections}`,
    );
    assert.equal(level.spawns.strings.length, want.strings, `level ${i} strings`);
    assert.equal(level.spawns.bills.length, want.bills, `level ${i} bills`);
    assert.ok(level.spawns.hazards.length >= 4, `level ${i} needs >= 4 hazards`);
  });
});

test('every spawn sits inside the level bounds', () => {
  LEVELS.forEach((level, i) => {
    const inBounds = (x, y, label) => {
      assert.ok(x >= 0 && x <= level.widthPx, `level ${i} ${label} x=${x} out of [0, ${level.widthPx}]`);
      assert.ok(y >= 0 && y <= SCREEN_H, `level ${i} ${label} y=${y} out of [0, ${SCREEN_H}]`);
    };
    for (const [x, y] of level.spawns.reflections) inBounds(x, y, 'reflection');
    for (const [x, y] of level.spawns.strings) inBounds(x, y, 'string');
    for (const [x, y] of level.spawns.bills) inBounds(x, y, 'bill');
    for (const [kind, x, y, min, max] of level.spawns.hazards) {
      assert.ok(HAZARD_KINDS.has(kind), `level ${i} unknown hazard kind ${kind}`);
      inBounds(x, y, `hazard ${kind}`);
      assert.ok(min >= 0 && max <= level.widthPx, `level ${i} hazard patrol out of bounds`);
      assert.ok(min <= x && x <= max, `level ${i} hazard ${kind} starts outside its patrol`);
    }
  });
});

test('string and bill pickups are never buried inside a solid', () => {
  LEVELS.forEach((level, i) => {
    const check = (rect, label) => {
      for (const solid of level.solids) {
        assert.ok(!overlaps(rect, solid), `level ${i} ${label} at ${rect.x},${rect.y} is inside a solid`);
      }
    };
    for (const [x, y] of level.spawns.strings) check({ x, y, w: 10, h: 6 }, 'string');
    for (const [x, y] of level.spawns.bills) check({ x, y, w: 12, h: 7 }, 'bill');
  });
});

test('every level has a ground solid spanning the spawn point', () => {
  LEVELS.forEach((level, i) => {
    const start = level.solids.find(
      (s) => s.y === GROUND_TOP && s.x <= SPAWN_X && s.x + s.w >= SPAWN_X + PLAYER_W,
    );
    assert.ok(start, `level ${i} has no ground solid under the spawn at x=${SPAWN_X}`);
    assert.ok(start.h > 0);
  });
});

test('every level has ground under the end-of-level trigger zone', () => {
  LEVELS.forEach((level, i) => {
    const triggerX = level.widthPx - 200;
    const end = level.solids.find(
      (s) => s.y === GROUND_TOP && s.x <= triggerX && s.x + s.w >= level.widthPx,
    );
    assert.ok(end, `level ${i} has no ground under the exit zone at x=${triggerX}`);
  });
});

test('solids are well formed and stay inside the level', () => {
  LEVELS.forEach((level, i) => {
    assert.ok(level.solids.length > 0);
    for (const s of level.solids) {
      assert.ok(s.w > 0 && s.h > 0, `level ${i} degenerate solid`);
      assert.ok(s.x >= 0 && s.x + s.w <= level.widthPx, `level ${i} solid escapes the level width`);
      assert.ok(s.y >= 0 && s.y < SCREEN_H, `level ${i} solid escapes vertically`);
    }
  });
});

test('checkpoints ascend, stay in bounds, and stand on ground', () => {
  LEVELS.forEach((level, i) => {
    assert.ok(level.checkpoints.length >= 2, `level ${i} needs checkpoints`);
    for (let k = 0; k < level.checkpoints.length; k++) {
      const cp = level.checkpoints[k];
      assert.ok(cp > 0 && cp <= level.widthPx, `level ${i} checkpoint ${cp} out of bounds`);
      if (k > 0) assert.ok(cp > level.checkpoints[k - 1], `level ${i} checkpoints must ascend`);
      const under = level.solids.find(
        (s) => s.y === GROUND_TOP && s.x <= cp && s.x + s.w >= cp + PLAYER_W,
      );
      assert.ok(under, `level ${i} checkpoint at ${cp} has no ground to respawn on`);
    }
  });
});

test('each level has three parallax layers at 0.2/0.5/0.8', () => {
  LEVELS.forEach((level, i) => {
    assert.equal(level.parallax.length, 3, `level ${i} parallax layers`);
    assert.deepEqual(
      level.parallax.map((l) => l.speed),
      [0.2, 0.5, 0.8],
      `level ${i} parallax speeds`,
    );
    for (const layer of level.parallax) {
      assert.ok(PARALLAX_KINDS.has(layer.kind), `level ${i} unknown parallax kind ${layer.kind}`);
      assert.match(layer.color, /^#[0-9a-f]{6}$/i, `level ${i} parallax color`);
      assert.ok(layer.amplitude > 0, `level ${i} parallax amplitude`);
    }
  });
});

test('reachability smoke check: no horizontal gap in the path wider than 96px', () => {
  LEVELS.forEach((level, i) => {
    // Ground row only: a floating platform must never mask a pit in the floor.
    // Seeded at x=0 so a gap at the very start of the level is caught too.
    const groundRow = level.solids
      .filter((s) => s.y === GROUND_TOP)
      .sort((a, b) => a.x - b.x);
    assert.ok(groundRow.length > 0, `level ${i} has no ground row`);
    let reach = 0;
    for (const s of groundRow) {
      const gap = s.x - reach;
      assert.ok(gap <= MAX_GAP, `level ${i}: ${gap}px gap before ground at x=${s.x} (max ${MAX_GAP})`);
      reach = Math.max(reach, s.x + s.w);
    }
    assert.ok(reach >= level.widthPx, `level ${i} ground stops at ${reach}, level is ${level.widthPx} wide`);
  });
});

test('reachability smoke check: every raised solid has a step-up within 64px', () => {
  LEVELS.forEach((level, i) => {
    const groundY = Math.max(...level.solids.map((s) => s.y));
    for (const s of level.solids) {
      if (s.y >= groundY) continue; // ground level: nothing to climb to
      const support = level.solids.some(
        (t) =>
          t !== s &&
          t.y > s.y &&
          t.y - s.y <= MAX_CLIMB &&
          rectsHorizontalDistance(s, t) <= MAX_GAP,
      );
      assert.ok(support, `level ${i}: platform at ${s.x},${s.y} has no reachable step-up below it`);
    }
  });
});

test('raised solids leave headroom for the player to stand', () => {
  LEVELS.forEach((level, i) => {
    for (const s of level.solids) {
      const standing = { x: s.x, y: s.y - PLAYER_H, w: s.w, h: PLAYER_H };
      for (const other of level.solids) {
        if (other === s) continue;
        assert.ok(
          !overlaps(standing, other),
          `level ${i}: solid at ${other.x},${other.y} blocks standing on the solid at ${s.x},${s.y}`,
        );
      }
    }
  });
});
