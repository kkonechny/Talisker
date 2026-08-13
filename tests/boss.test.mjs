import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  createBoss,
  BOSS_TYPES,
  BOSS_NAMES,
  BOSS_BANNER_TEXT,
  BOSS_START_SIZE,
  BOSS_SHRINK,
  BOSS_CONTAIN_SIZE,
} from '../js/boss.js';

const DT = 1 / 240;
const EPS = 0.03; // one-and-a-bit sim steps of slack on timing assertions

/** Fixed rng so every test is deterministic. */
const half = () => 0.5;

function seeded(seed) {
  let a = (seed + 0x6d2b79f5) >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const player = { x: 150, y: 138, w: 20, h: 14 };

function run(boss, seconds, dt = DT) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) boss.update(dt, player);
}

/** Times (in sim seconds) at which the boss changed phase. */
function phaseTimeline(boss, seconds, dt = DT) {
  const events = [];
  let t = 0;
  let prev = boss.phase;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    boss.update(dt, player);
    t += dt;
    if (boss.phase !== prev) {
      events.push({ t, phase: boss.phase });
      prev = boss.phase;
    }
  }
  return events;
}

/** First sim time at which a live, non-telegraph (harmful) beam exists. */
function firstLiveBeamTime(boss, seconds, dt = DT) {
  let t = 0;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    boss.update(dt, player);
    t += dt;
    if (boss.beams.some((b) => !b.telegraph)) return t;
  }
  return null;
}

function pounceUntilVulnerable(boss, limit = 10) {
  let t = 0;
  while (!boss.vulnerable && t < limit) {
    boss.update(DT, player);
    t += DT;
  }
  return boss.vulnerable;
}

// ---------------------------------------------------------------------------
// Shared rules
// ---------------------------------------------------------------------------

test('the banner text is exactly the family in-joke', () => {
  assert.equal(BOSS_BANNER_TEXT, 'No one freak out...');
  // Byte-exact: three ASCII periods, no unicode ellipsis, no trailing space.
  assert.equal(BOSS_BANNER_TEXT.length, 19);
  assert.equal(BOSS_BANNER_TEXT.codePointAt(18), 0x2e);
  assert.ok(!BOSS_BANNER_TEXT.includes('…'));
});

test('every boss starts at size 64, uncontained and vulnerable', () => {
  for (const type of ['prism', 'disco', 'glare']) {
    const boss = createBoss(type, half);
    assert.equal(boss.type, type);
    assert.equal(boss.size, BOSS_START_SIZE);
    assert.equal(boss.size, 64);
    assert.equal(boss.contained, false);
    assert.equal(boss.vulnerable, true);
    assert.equal(boss.phase, 'vulnerable');
    assert.deepEqual(boss.beams, []);
    assert.equal(typeof boss.x, 'number');
    assert.equal(typeof boss.y, 'number');
    assert.ok(BOSS_NAMES[type].length > 0);
  }
});

test('createBoss rejects an unknown type', () => {
  assert.throws(() => createBoss('sparkle', half), /sparkle/);
});

test('onPounce while vulnerable shrinks the boss by 12', () => {
  const boss = createBoss('prism', half);
  assert.equal(boss.onPounce(), true);
  assert.equal(boss.size, 64 - BOSS_SHRINK);
  assert.equal(boss.size, 52);
  assert.equal(boss.contained, false);
});

test('onPounce while not vulnerable does nothing', () => {
  const boss = createBoss('prism', half);
  run(boss, 2.2); // past the 2s vulnerable window: telegraphing now
  assert.equal(boss.vulnerable, false);
  const before = boss.size;
  assert.equal(boss.onPounce(), false);
  assert.equal(boss.size, before);
  assert.equal(boss.contained, false);
});

test('a hit ends the vulnerable window and darts the boss elsewhere', () => {
  // rng 0.99 -> a dart target near the right wall, far from the 160 spawn.
  const boss = createBoss('prism', () => 0.99);
  const startX = boss.x;
  boss.onPounce();
  assert.equal(boss.vulnerable, false);
  assert.equal(boss.phase, 'dart', 'a landed hit must put the boss in its dart');
  assert.deepEqual(boss.beams, [], 'the dart drops any beam it was holding');

  run(boss, 0.8);
  const moved = Math.abs(boss.x - startX);
  // Drift alone could only manage 22px/s * 0.8s = 17.6px in that window, so a
  // displacement past 60px can only be the dart. Deleting the dart fails here.
  assert.ok(moved > 60, `expected a dart, got ${moved}px of travel`);
  assert.equal(boss.vulnerable, false, 'still untouchable after the dart');
});

test('four pounces leave the boss at 16 and alive; the fifth contains it', () => {
  const boss = createBoss('prism', half);
  const sizes = [];
  for (let i = 0; i < 4; i++) {
    assert.ok(pounceUntilVulnerable(boss), `boss never became vulnerable again (hit ${i + 1})`);
    assert.equal(boss.onPounce(), true);
    sizes.push(boss.size);
  }
  assert.deepEqual(sizes, [52, 40, 28, 16]);
  assert.equal(boss.contained, false, 'size 16 is not below the 16 threshold yet');

  assert.ok(pounceUntilVulnerable(boss));
  assert.equal(boss.onPounce(), true);
  assert.equal(boss.size, 4);
  assert.ok(boss.size < BOSS_CONTAIN_SIZE);
  assert.equal(boss.contained, true);
});

test('a contained boss stops attacking and ignores further pounces', () => {
  const boss = createBoss('disco', half);
  for (let i = 0; i < 5; i++) {
    pounceUntilVulnerable(boss);
    boss.onPounce();
  }
  assert.equal(boss.contained, true);
  assert.equal(boss.phase, 'contained');
  assert.deepEqual(boss.beams, []);
  const size = boss.size;
  run(boss, 3);
  assert.deepEqual(boss.beams, [], 'a contained boss must not fire again');
  assert.equal(boss.onPounce(), false);
  assert.equal(boss.size, size);
});

test('a hit sets a 0.15s white flash that ticks away', () => {
  const boss = createBoss('prism', half);
  boss.onPounce();
  assert.equal(boss.flash, 0.15);
  run(boss, 0.1);
  assert.ok(boss.flash > 0 && boss.flash < 0.15);
  run(boss, 0.2);
  assert.equal(boss.flash, 0);
});

test('box() is the size-square centered on x,y', () => {
  const boss = createBoss('prism', half);
  boss.x = 100;
  boss.y = 80;
  assert.deepEqual(boss.box(), { x: 68, y: 48, w: 64, h: 64 });
});

// ---------------------------------------------------------------------------
// Per-type patterns and timings
// ---------------------------------------------------------------------------

test('the type table matches the brief exactly', () => {
  assert.deepEqual(
    { ...BOSS_TYPES.prism, driftSpeed: 0, dartSpeed: 0, minionsPerCycle: 0, beamW: 0 },
    { cycle: 3, telegraph: 0.8, vulnerable: 2, attack: 0.2, driftSpeed: 0, dartSpeed: 0, minionsPerCycle: 0, beamW: 0 },
  );
  assert.deepEqual(
    { ...BOSS_TYPES.disco, driftSpeed: 0, dartSpeed: 0, minionsPerCycle: 0, beamW: 0 },
    { cycle: 2.5, telegraph: 0.6, vulnerable: 1.5, attack: 0.4, driftSpeed: 0, dartSpeed: 0, minionsPerCycle: 0, beamW: 0 },
  );
  assert.deepEqual(
    { ...BOSS_TYPES.glare, driftSpeed: 0, dartSpeed: 0, minionsPerCycle: 0, beamW: 0 },
    { cycle: 2, telegraph: 0.5, vulnerable: 1.2, attack: 0.3, driftSpeed: 0, dartSpeed: 0, minionsPerCycle: 0, beamW: 0 },
  );
  // Every cycle is exactly vulnerable + telegraph + attack.
  for (const t of Object.values(BOSS_TYPES)) {
    assert.ok(Math.abs(t.cycle - (t.vulnerable + t.telegraph + t.attack)) < 1e-9);
  }
  assert.equal(BOSS_TYPES.disco.minionsPerCycle, 2);
  assert.equal(BOSS_TYPES.prism.minionsPerCycle, 0);
  assert.equal(BOSS_TYPES.glare.minionsPerCycle, 0);
});

test('prism drops a telegraphed vertical beam within 3.2s', () => {
  const boss = createBoss('prism', half);
  let t = 0;
  let seen = null;
  while (t < 3.2 && !seen) {
    boss.update(DT, player);
    t += DT;
    if (boss.beams.length) seen = { t, beam: { ...boss.beams[0] } };
  }
  assert.ok(seen, 'prism emitted no beam within 3.2s');
  assert.ok(Math.abs(seen.t - 2) < 0.1, `telegraph should start at 2s, got ${seen.t}`);
  assert.equal(seen.beam.telegraph, true);
  assert.ok(seen.beam.h > seen.beam.w, 'prism beam should be vertical');
  for (const k of ['x', 'y', 'w', 'h', 'ttl']) {
    assert.equal(typeof seen.beam[k], 'number', `beam.${k} should be a number`);
  }
});

test('beams telegraph, fire, then expire on their ttl', () => {
  const boss = createBoss('prism', half);
  run(boss, 2.1);
  assert.equal(boss.beams.length, 1);
  assert.equal(boss.beams[0].telegraph, true, 'still telegraphing at 2.1s');

  run(boss, 0.8); // 2.9s: 0.1s into the 0.2s attack
  assert.equal(boss.beams.length, 1);
  assert.equal(boss.beams[0].telegraph, false, 'beam should be live at 2.9s');

  run(boss, 0.2); // 3.1s: past the attack window
  assert.deepEqual(boss.beams, [], 'beam should have expired on its ttl');
  assert.equal(boss.vulnerable, true, 'and the boss is vulnerable again');
});

test('each type runs vulnerable -> telegraph -> attack on its own clock', () => {
  const expected = {
    prism: { vulnerable: 2, telegraph: 0.8, cycle: 3 },
    disco: { vulnerable: 1.5, telegraph: 0.6, cycle: 2.5 },
    glare: { vulnerable: 1.2, telegraph: 0.5, cycle: 2 },
  };

  for (const [type, spec] of Object.entries(expected)) {
    const boss = createBoss(type, half);
    const events = phaseTimeline(boss, spec.cycle * 2 + 0.2);
    const phases = events.map((e) => e.phase);
    assert.deepEqual(
      phases.slice(0, 5),
      ['telegraph', 'attack', 'vulnerable', 'telegraph', 'attack'],
      `${type} phase order`,
    );
    // First cycle.
    assert.ok(
      Math.abs(events[0].t - spec.vulnerable) < EPS,
      `${type}: telegraph should start at ${spec.vulnerable}s, got ${events[0].t}`,
    );
    assert.ok(
      Math.abs(events[1].t - (spec.vulnerable + spec.telegraph)) < EPS,
      `${type}: attack should start at ${spec.vulnerable + spec.telegraph}s, got ${events[1].t}`,
    );
    assert.ok(
      Math.abs(events[2].t - spec.cycle) < EPS,
      `${type}: cycle should restart at ${spec.cycle}s, got ${events[2].t}`,
    );
    // And it repeats on the same period.
    assert.ok(
      Math.abs(events[3].t - (spec.cycle + spec.vulnerable)) < EPS,
      `${type}: second cycle drifted (${events[3].t})`,
    );
  }
});

test('each type fires its beam exactly one telegraph after the vulnerable window', () => {
  const cases = [
    ['prism', 2.8, 1],
    ['disco', 2.1, 4],
    ['glare', 1.7, 1],
  ];
  for (const [type, fireTime, beamCount] of cases) {
    const boss = createBoss(type, half);
    const t = firstLiveBeamTime(boss, fireTime + 0.5);
    assert.ok(t !== null, `${type} never fired a live beam`);
    assert.ok(Math.abs(t - fireTime) < EPS, `${type} fired at ${t}, expected ${fireTime}`);
    assert.equal(boss.beams.length, beamCount, `${type} beam count`);
    assert.ok(boss.beams.every((b) => !b.telegraph));
  }
});

test('disco sprays 4 radial beams and releases 2 minions per cycle', () => {
  const boss = createBoss('disco', seeded(3));
  assert.deepEqual(boss.consumeMinionSpawns(), []);
  run(boss, 2.2); // past the 2.1s fire time of the first cycle
  assert.equal(boss.beams.length, 4);
  const spawns = boss.consumeMinionSpawns();
  assert.equal(spawns.length, 2);
  for (const s of spawns) {
    assert.ok(s.x >= 0 && s.x <= 320, `minion x ${s.x} off-screen`);
    assert.ok(s.y >= 0 && s.y <= 152, `minion y ${s.y} off-screen`);
  }
  assert.deepEqual(boss.consumeMinionSpawns(), [], 'consuming clears the queue');
  run(boss, 2.5); // one more full cycle
  assert.equal(boss.consumeMinionSpawns().length, 2);
});

test('prism and glare never release minions', () => {
  for (const type of ['prism', 'glare']) {
    const boss = createBoss(type, seeded(5));
    run(boss, 8);
    assert.deepEqual(boss.consumeMinionSpawns(), [], `${type} released minions`);
  }
});

test('glare sweeps its beam across the arena while it is live', () => {
  const boss = createBoss('glare', half);
  run(boss, 1.75); // just after the 1.7s fire time
  assert.equal(boss.beams.length, 1);
  const startX = boss.beams[0].x;
  run(boss, 0.2);
  const beam = boss.beams[0];
  assert.ok(beam, 'sweep beam expired too early');
  assert.notEqual(beam.x, startX, 'glare beam should sweep horizontally');
});

test('glare darts twice as fast as prism', () => {
  assert.equal(BOSS_TYPES.glare.dartSpeed, 2 * BOSS_TYPES.prism.dartSpeed);

  // Same start, same rng (so the same dart target) -> glare arrives in half the time.
  const durations = ['prism', 'glare'].map((type) => {
    const boss = createBoss(type, half);
    boss.x = 40;
    boss.onPounce();
    let t = 0;
    while (boss.phase === 'dart' && t < 5) {
      boss.update(DT, player);
      t += DT;
    }
    return t;
  });
  assert.ok(durations[0] > 0.1, `prism dart was instant (${durations[0]})`);
  assert.ok(
    Math.abs(durations[1] - durations[0] / 2) < 0.05,
    `glare dart ${durations[1]} should be half of prism's ${durations[0]}`,
  );
});

test('a live beam never coexists with a vulnerable boss, on any frame', () => {
  for (const type of ['prism', 'disco', 'glare']) {
    const boss = createBoss(type, seeded(23));
    for (let i = 0; i < 240 * 20; i++) {
      boss.update(DT, player);
      // Halfway through, land a hit so the interrupted cycle is covered too.
      if (i === 240 * 10 && boss.vulnerable) boss.onPounce();
      const live = boss.beams.filter((b) => !b.telegraph);
      assert.ok(
        !(boss.vulnerable && live.length),
        `${type}: ${live.length} live beam(s) while vulnerable at step ${i}`,
      );
      for (const b of boss.beams) {
        assert.ok(b.ttl > 0 || b.telegraph, `${type}: expired live beam kept at step ${i}`);
      }
    }
  }
});

test('the boss stays inside the arena and dips into pounce range when vulnerable', () => {
  for (const type of ['prism', 'disco', 'glare']) {
    const boss = createBoss(type, seeded(11));
    let sawReachable = false;
    for (let i = 0; i < 240 * 12; i++) {
      boss.update(DT, player);
      assert.ok(boss.x >= 20 && boss.x <= 300, `${type} drifted off-screen (x=${boss.x})`);
      assert.ok(boss.y >= 10 && boss.y <= 130, `${type} left its float band (y=${boss.y})`);
      // A ground jump tops out with the cat's body spanning y 81..95, so a
      // vulnerable boss must have its box top above 95 to be pounceable.
      if (boss.vulnerable && boss.box().y < 95) sawReachable = true;
    }
    assert.ok(sawReachable, `${type} was never reachable from a ground jump`);
  }
});

test('all randomness comes from the injected rng', () => {
  const a = createBoss('disco', seeded(42));
  const b = createBoss('disco', seeded(42));
  for (let i = 0; i < 600; i++) {
    a.update(DT, player);
    b.update(DT, player);
  }
  a.onPounce();
  b.onPounce();
  for (let i = 0; i < 600; i++) {
    a.update(DT, player);
    b.update(DT, player);
  }
  assert.equal(a.x, b.x);
  assert.equal(a.y, b.y);
  assert.deepEqual(a.consumeMinionSpawns(), b.consumeMinionSpawns());
});

test('js/boss.js is pure logic (no DOM, no ambient randomness)', () => {
  const raw = readFileSync(fileURLToPath(new URL('../js/boss.js', import.meta.url)), 'utf8');
  // Prose mentions these names; only real code counts.
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  for (const banned of ['Math.random', 'window.', 'document.', 'fetch(', 'globalThis']) {
    assert.ok(!code.includes(banned), `js/boss.js must not reference ${banned}`);
  }
});
