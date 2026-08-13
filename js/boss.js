// Pure boss logic: the three containable reflection bosses.
// No `window`/`document`/`fetch` references and no ambient randomness — every
// random choice comes from the `rng` injected into `createBoss`, so a fight
// replays identically given the same seed. The boss scene owns all drawing,
// collision and scoring; this module only owns the boss's own state machine.
//
// Coordinates are arena-space (the boss arena is a single non-scrolling
// 320x180 screen, so world x == screen x). `x`/`y` are the boss's CENTER;
// `box()` turns that into the size-square used for pounce overlap.
//
// The cycle, per type, is exactly:
//
//   vulnerable (V)  ->  telegraph (T)  ->  attack (A)  ->  vulnerable ...
//
// with V + T + A == cycle, so "drops a beam every 3s" and "vulnerable 2s
// between attacks" describe the same clock. A landed pounce interrupts the
// cycle: the boss darts to a new spot (phase 'dart') and then resumes at the
// telegraph, which is what makes each hit cost the player the rest of that
// vulnerable window.

import { SCREEN_W, GROUND_TOP } from './levels.js';

/** The line. It is the whole point. Do not touch. */
export const BOSS_BANNER_TEXT = 'No one freak out...';

export const BOSS_START_SIZE = 64;
/** Every landed pounce takes this much diameter off the boss. */
export const BOSS_SHRINK = 12;
/** Below this size the reflection is contained (64 -> 52 -> 40 -> 28 -> 16 -> 4). */
export const BOSS_CONTAIN_SIZE = 16;
/** How long a hit boss flashes white. */
export const BOSS_FLASH_TIME = 0.15;

export const BOSS_NAMES = {
  prism: 'THE PUDDLE PRISM',
  disco: 'THE DISCO BALL',
  glare: 'THE SKYLINE GLARE',
};

/**
 * Per-type pattern/timing table, straight from the brief.
 * `attack` is always `cycle - vulnerable - telegraph`.
 */
export const BOSS_TYPES = {
  prism: {
    cycle: 3,
    vulnerable: 2,
    telegraph: 0.8,
    attack: 0.2,
    driftSpeed: 22,
    dartSpeed: 160,
    minionsPerCycle: 0,
    beamW: 12,
  },
  disco: {
    cycle: 2.5,
    vulnerable: 1.5,
    telegraph: 0.6,
    attack: 0.4,
    driftSpeed: 34,
    dartSpeed: 160,
    minionsPerCycle: 2,
    beamW: 8,
  },
  glare: {
    cycle: 2,
    vulnerable: 1.2,
    telegraph: 0.5,
    attack: 0.3,
    driftSpeed: 46,
    dartSpeed: 320,
    minionsPerCycle: 0,
    beamW: 16,
  },
};

/** Float band. The boss dips while vulnerable so a ground jump-pounce reaches it. */
const HOVER_Y = 64;
const DIP_Y = 92;
const Y_EASE = 6; // per second

/** Drift bounds for the horizontal patterns and for dart targets. */
const MARGIN = 40;
const DISCO_CX = SCREEN_W / 2;
const DISCO_RX = 70;
const DISCO_RY = 12;
const DISCO_SPIN = 1.2; // rad/s
const GLARE_SWEEP_SPEED = 300; // px/s while the sweep beam is live
const GLARE_SWEEP_LEAD = 60; // how far ahead of the boss the sweep starts

/** x-range each type is allowed to dart to, so its pattern stays continuous. */
const DART_RANGE = {
  prism: [MARGIN, SCREEN_W - MARGIN],
  disco: [DISCO_CX - DISCO_RX, DISCO_CX + DISCO_RX],
  glare: [MARGIN, SCREEN_W - MARGIN],
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * @param {'prism'|'disco'|'glare'} type
 * @param {() => number} rng injected 0..1 source; the module never uses Math.random
 */
export function createBoss(type, rng) {
  const cfg = BOSS_TYPES[type];
  if (!cfg) throw new Error(`boss: unknown type ${type}`);
  const random = typeof rng === 'function' ? rng : () => 0.5;
  const [dartLo, dartHi] = DART_RANGE[type];

  let phaseTime = 0;
  let baseY = DIP_Y; // eased float height, before the disco's circling offset
  let driftDir = random() < 0.5 ? -1 : 1;
  let angle = 0; // disco only
  let dartTarget = 0;
  let minionQueue = [];

  const boss = {
    type,
    name: BOSS_NAMES[type],
    x: SCREEN_W / 2,
    y: DIP_Y,
    size: BOSS_START_SIZE,
    phase: 'vulnerable', // vulnerable | telegraph | attack | dart | contained
    vulnerable: true,
    contained: false,
    flash: 0,
    beams: [],

    /** The square used for pounce overlap, centered on x,y. */
    box() {
      const half = boss.size / 2;
      return { x: boss.x - half, y: boss.y - half, w: boss.size, h: boss.size };
    },

    /**
     * Minion sparkles the boss has released since the last call (disco only).
     * Returns `[{x, y}, ...]` and clears the queue — the scene turns each into
     * a catchable `createReflection`.
     */
    consumeMinionSpawns() {
      const out = minionQueue;
      minionQueue = [];
      return out;
    },

    /**
     * Called by the scene when a pouncing player overlaps the boss. Only counts
     * while `vulnerable`; returns whether it landed.
     */
    onPounce() {
      if (boss.contained || !boss.vulnerable) return false;

      boss.size -= BOSS_SHRINK;
      boss.flash = BOSS_FLASH_TIME;
      boss.vulnerable = false;
      boss.beams = [];

      if (boss.size < BOSS_CONTAIN_SIZE) {
        boss.contained = true;
        boss.phase = 'contained';
        return true;
      }

      // Dart away, then pick the cycle back up at the telegraph.
      dartTarget = dartLo + random() * (dartHi - dartLo);
      boss.phase = 'dart';
      phaseTime = 0;
      return true;
    },

    update(dt, playerBox = null) {
      if (boss.flash > 0) boss.flash = Math.max(0, boss.flash - dt);
      if (boss.contained) return;

      phaseTime += dt;
      if (boss.phase === 'dart') stepDart(dt, playerBox);
      else stepCycle(playerBox);

      stepMotion(dt);
      stepBeams(dt);
    },
  };

  function targetY() {
    return boss.vulnerable ? DIP_Y : HOVER_Y;
  }

  function stepDart(dt, playerBox) {
    const step = cfg.dartSpeed * dt;
    const delta = dartTarget - boss.x;
    if (Math.abs(delta) <= step) {
      boss.x = dartTarget;
      // Keep the disco's circle continuous from wherever it landed.
      if (type === 'disco') angle = Math.acos(clamp((boss.x - DISCO_CX) / DISCO_RX, -1, 1));
      phaseTime = 0; // the interrupted cycle restarts at the telegraph
      enterTelegraph(playerBox);
    } else {
      boss.x += Math.sign(delta) * step;
    }
  }

  function stepCycle(playerBox) {
    if (boss.phase === 'vulnerable') {
      if (phaseTime >= cfg.vulnerable) {
        phaseTime -= cfg.vulnerable;
        enterTelegraph(playerBox);
      }
      return;
    }
    if (boss.phase === 'telegraph') {
      if (phaseTime >= cfg.telegraph) {
        phaseTime -= cfg.telegraph;
        enterAttack();
      }
      return;
    }
    if (boss.phase === 'attack') {
      if (phaseTime >= cfg.attack) {
        phaseTime -= cfg.attack;
        boss.phase = 'vulnerable';
        boss.vulnerable = true;
        // Sub-frame safety: a beam's ttl runs out on the same clock as the
        // phase, but clearing here means a live beam can never survive into
        // the vulnerable window for even one frame.
        boss.beams = [];
      }
    }
  }

  function enterTelegraph(playerBox = null) {
    boss.phase = 'telegraph';
    boss.vulnerable = false;
    boss.beams = buildBeams(playerBox);
  }

  function enterAttack() {
    boss.phase = 'attack';
    for (const beam of boss.beams) {
      beam.telegraph = false;
      beam.ttl = cfg.attack;
    }
    for (let i = 0; i < cfg.minionsPerCycle; i++) {
      minionQueue.push({
        x: clamp(boss.x + (random() - 0.5) * 140, 12, SCREEN_W - 12),
        y: clamp(50 + random() * 70, 0, GROUND_TOP),
      });
    }
  }

  /** Beams are axis-aligned rects; `telegraph` ones are harmless warnings. */
  function beam(x, y, w, h, vx = 0) {
    return { x, y, w, h, vx, ttl: cfg.telegraph, telegraph: true };
  }

  function buildBeams(playerBox) {
    const half = cfg.beamW / 2;
    if (type === 'prism') {
      // One vertical column dropped from the boss to the ground.
      return [beam(boss.x - half, boss.y, cfg.beamW, Math.max(0, GROUND_TOP - boss.y))];
    }
    if (type === 'disco') {
      // Four radial arms (up / down / left / right), axis-aligned.
      return [
        beam(boss.x - half, 0, cfg.beamW, Math.max(0, boss.y)),
        beam(boss.x - half, boss.y, cfg.beamW, Math.max(0, GROUND_TOP - boss.y)),
        beam(0, boss.y - half, Math.max(0, boss.x), cfg.beamW),
        beam(boss.x, boss.y - half, Math.max(0, SCREEN_W - boss.x), cfg.beamW),
      ];
    }
    // glare: a full-height column that sweeps toward the player once it fires.
    const playerCx = playerBox ? playerBox.x + playerBox.w / 2 : SCREEN_W / 2;
    const dir = playerCx >= boss.x ? 1 : -1;
    const startX = clamp(boss.x - dir * GLARE_SWEEP_LEAD, half, SCREEN_W - half);
    return [beam(startX - half, 0, cfg.beamW, GROUND_TOP, dir * GLARE_SWEEP_SPEED)];
  }

  function stepMotion(dt) {
    baseY += (targetY() - baseY) * Math.min(1, dt * Y_EASE);

    if (boss.phase === 'dart') {
      boss.y = baseY;
      return;
    }

    if (type === 'disco') {
      angle += DISCO_SPIN * dt;
      boss.x = DISCO_CX + Math.cos(angle) * DISCO_RX;
      boss.y = baseY + Math.sin(angle) * DISCO_RY;
      return;
    }

    boss.x += driftDir * cfg.driftSpeed * dt;
    if (boss.x <= MARGIN) {
      boss.x = MARGIN;
      driftDir = 1;
    } else if (boss.x >= SCREEN_W - MARGIN) {
      boss.x = SCREEN_W - MARGIN;
      driftDir = -1;
    }
    boss.y = baseY;
  }

  function stepBeams(dt) {
    if (!boss.beams.length) return;
    const live = [];
    for (const b of boss.beams) {
      b.ttl -= dt;
      if (!b.telegraph) {
        if (b.vx) {
          b.x = clamp(b.x + b.vx * dt, -b.w, SCREEN_W);
        }
        if (b.ttl <= 0) continue; // expired
      }
      live.push(b);
    }
    boss.beams = live;
  }

  return boss;
}

export default createBoss;
