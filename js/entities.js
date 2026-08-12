// Pure entity factories: reflections, string pickups, bills, hazards.
// No `window`/`document`/`fetch` references — must import cleanly in Node.
// Randomness (if ever needed) must come only from the injected `ctx.rng`.
//
// Every factory returns `{x,y,w,h,type,alive,update(dt, ctx)}` where
// `ctx = { player: {x,y,w,h}, rng: () => number }`. The level scene (a later
// task) owns catch/pickup/damage effects — entities here only own their own
// movement/behavior state.

export const HAZARD_DAMAGE = 20;
export const STRING_REFILL = 25;

const HAZARD_SIZES = {
  gull: { w: 12, h: 10 },
  crow: { w: 12, h: 10 },
  raccoon: { w: 16, h: 10 },
  cart: { w: 16, h: 12 },
};

const BOBBING_HAZARDS = new Set(['gull', 'crow']);

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * A sparkle that idles in a slow circle around its spawn point ("home") and
 * flees directly away from the player when they get close, while never
 * drifting more than `homeR` from home — so a cornering player can always
 * eventually catch it.
 */
export function createReflection(x, y, homeR = 40) {
  const w = 6;
  const h = 6;
  const homeX = x;
  const homeY = y;
  const driftRadius = 4;
  const driftPeriod = 3; // seconds per revolution
  const fleeSpeed = 90; // px/s
  const fleeTriggerDist = 48; // px

  return {
    x: homeX - w / 2,
    y: homeY - h / 2,
    w,
    h,
    type: 'reflection',
    alive: true,
    _driftAngle: 0,
    update(dt, ctx) {
      const cx = this.x + w / 2;
      const cy = this.y + h / 2;
      const player = ctx.player;
      const pcx = player.x + player.w / 2;
      const pcy = player.y + player.h / 2;
      const toPlayer = distance(cx, cy, pcx, pcy);

      if (toPlayer < fleeTriggerDist) {
        let dx = cx - pcx;
        let dy = cy - pcy;
        const mag = Math.hypot(dx, dy) || 1;
        dx /= mag;
        dy /= mag;

        let nx = cx + dx * fleeSpeed * dt;
        let ny = cy + dy * fleeSpeed * dt;

        const fromHome = distance(nx, ny, homeX, homeY);
        if (fromHome > homeR) {
          const hx = (nx - homeX) / fromHome;
          const hy = (ny - homeY) / fromHome;
          nx = homeX + hx * homeR;
          ny = homeY + hy * homeR;
        }

        this.x = nx - w / 2;
        this.y = ny - h / 2;
      } else {
        this._driftAngle += ((2 * Math.PI) / driftPeriod) * dt;
        const nx = homeX + Math.cos(this._driftAngle) * driftRadius;
        const ny = homeY + Math.sin(this._driftAngle) * driftRadius;
        this.x = nx - w / 2;
        this.y = ny - h / 2;
      }
    },
  };
}

/** A static pickup that refills the string meter (STRING_REFILL). */
export function createString(x, y) {
  return {
    x,
    y,
    w: 10,
    h: 6,
    type: 'string',
    alive: true,
    update() {},
  };
}

/** A gentle sine-bobbing collectible worth bonus points; x never changes. */
export function createBill(x, y) {
  const w = 12;
  const h = 7;
  const baseY = y;
  const amplitude = 3;
  const period = 2; // seconds

  return {
    x,
    y,
    w,
    h,
    type: 'bill',
    alive: true,
    _t: 0,
    update(dt) {
      this._t += dt;
      this.y = baseY + Math.sin(((2 * Math.PI) / period) * this._t) * amplitude;
    },
  };
}

/**
 * A patrolling hazard. `patrolMin`/`patrolMax` are x-coordinates for the
 * entity's left edge; it reverses direction on reaching either bound.
 * Gulls and crows additionally bob vertically; this never affects patrol x.
 * Touching the player costs HAZARD_DAMAGE string (the scene applies the
 * damage and invulnerability window).
 */
export function createHazard(kind, x, y, patrolMin, patrolMax) {
  const size = HAZARD_SIZES[kind];
  const speed = 40; // px/s
  const bobs = BOBBING_HAZARDS.has(kind);
  const baseY = y;
  const bobAmplitude = 6;
  const bobPeriod = 1.5; // seconds

  return {
    x,
    y,
    w: size.w,
    h: size.h,
    type: 'hazard',
    kind,
    alive: true,
    _dir: 1,
    _t: 0,
    update(dt) {
      this.x += this._dir * speed * dt;
      if (this.x <= patrolMin) {
        this.x = patrolMin;
        this._dir = 1;
      } else if (this.x >= patrolMax) {
        this.x = patrolMax;
        this._dir = -1;
      }

      if (bobs) {
        this._t += dt;
        this.y = baseY + Math.sin(((2 * Math.PI) / bobPeriod) * this._t) * bobAmplitude;
      }
    },
  };
}
