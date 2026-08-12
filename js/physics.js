// Pure physics logic: gravity integration + axis-separated AABB resolution.
// No `window`/`document`/`fetch` references — must import cleanly in Node.

export const GRAVITY = 900;
export const MOVE_SPEED = 110;
export const JUMP_VY = -320;
export const POUNCE_VX = 220;
export const POUNCE_VY = -140;
export const MAX_FALL = 380;

export function aabbOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function stepBody(body, dt, solids) {
  body.onGround = false;

  body.vy += GRAVITY * dt;
  if (body.vy > MAX_FALL) body.vy = MAX_FALL;

  // X axis: integrate then resolve. Capture direction before the loop so
  // that zeroing vx against the first overlapping solid doesn't cause a
  // second overlapping solid to be skipped in the same pass.
  body.x += body.vx * dt;
  const dirX = Math.sign(body.vx);
  for (const solid of solids) {
    if (!aabbOverlap(body, solid)) continue;
    if (dirX > 0) {
      body.x = solid.x - body.w;
      body.vx = 0;
    } else if (dirX < 0) {
      body.x = solid.x + solid.w;
      body.vx = 0;
    }
  }

  // Y axis: integrate then resolve. Same direction-capture fix as X.
  body.y += body.vy * dt;
  const dirY = Math.sign(body.vy);
  for (const solid of solids) {
    if (!aabbOverlap(body, solid)) continue;
    if (dirY > 0) {
      body.y = solid.y - body.h;
      body.vy = 0;
      body.onGround = true;
    } else if (dirY < 0) {
      body.y = solid.y + solid.h;
      body.vy = 0;
    }
  }

  return body;
}
