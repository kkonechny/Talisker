// Level scene: player state machine, camera, entity updates, pickups,
// pounce-catch detection, hazards, checkpoints and the HUD. Browser-only glue
// (it draws), but all of its logic leans on the pure modules.
//
// Transitions leave through a single seam: `game.onLevelEnd(game)`. Task 7
// swaps that for "run the boss scene, then advance"; nothing else in here
// needs to know.

import {
  LEVELS,
  GROUND_TOP,
  SPAWN_X,
  SCREEN_W,
  SCREEN_H,
  END_ZONE,
} from './levels.js';
import {
  stepBody,
  aabbOverlap,
  MOVE_SPEED,
  JUMP_VY,
  POUNCE_VX,
  POUNCE_VY,
} from './physics.js';
import {
  createReflection,
  createString,
  createBill,
  createHazard,
  HAZARD_DAMAGE,
  STRING_REFILL,
} from './entities.js';
import { comboMultiplier } from './scoring.js';
import { drawSprite } from './sprites.js';
import { drawSky, drawParallax, drawSolids, drawHUD, drawSparkles } from './render.js';

const PLAYER_W = 20;
const PLAYER_H = 14;
// The 24x16 sprite is drawn 2px up and left of the 20x14 hitbox.
const SPRITE_DX = -2;
const SPRITE_DY = -2;

const POUNCE_TIME = 0.45;
const POUNCE_MIN_AIR = 0.08; // ignore the launch frame when checking "landed"
const INVULN_TIME = 1;
const FLOP_TIME = 1.1;
const CLEAR_TIME = 2;
const NAME_CARD_TIME = 2;
const CAMERA_LEAD = 128; // player sits at 40% of the 320px screen
const ACTIVE_RANGE = 400; // entities outside this band around the camera freeze
const WIGGLE_RANGE = 40; // butt-wiggle when a reflection is this close
// Falling into a gap flops the cat (the game never hard-fails). Triggering at
// the screen edge keeps the "-250" popup on screen.
const PIT_Y = SCREEN_H;

const ANIM_FRAME_TIME = {
  cat_idle: 0.55,
  cat_run: 0.09,
  cat_wiggle: 0.12,
};

/** Tiny seeded PRNG so entity ctx randomness is deterministic per level. */
function mulberry32(seed) {
  let a = (seed + 0x6d2b79f5) >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function comboLabel(combo) {
  const multiplier = comboMultiplier(combo);
  const text = Number.isInteger(multiplier) ? String(multiplier) : multiplier.toFixed(1);
  return `x${text}!`;
}

/**
 * Drop any latched jump/pounce press that no branch will act on this frame.
 * `justPressed` latches until consumed, so without this a press made during a
 * pounce, flop, clear card or pause would replay later — even in the next level.
 * Exported so the boss scene (js/bossScene.js) follows the exact same rule.
 */
export function dropActionInputs(input) {
  if (!input) return;
  input.consume('jump');
  input.consume('pounce');
}

export function createLevelScene(game, levelIndex) {
  const level = LEVELS[levelIndex];
  if (!level) throw new Error(`scenes: no level at index ${levelIndex}`);

  const rng = mulberry32(levelIndex + 1);
  const maxCamX = Math.max(0, level.widthPx - SCREEN_W);

  const player = {
    x: SPAWN_X,
    y: GROUND_TOP - PLAYER_H,
    w: PLAYER_W,
    h: PLAYER_H,
    vx: 0,
    vy: 0,
    onGround: true,
  };

  let entities = [];
  let mode = 'play'; // play | flop | clear | paused
  let facing = 1;
  let anim = 'cat_idle';
  let animTime = 0; // resets on animation change, drives the cat's frames
  let worldTime = 0; // never resets, drives entity animation
  let pounceTimer = 0;
  let pounceElapsed = 0;
  let invulnTimer = 0;
  let flopTimer = 0;
  let clearTimer = 0;
  let nameTimer = NAME_CARD_TIME;
  let timeRemaining = level.parTime;
  let camX = 0;
  let respawnX = SPAWN_X;
  let checkpointsPassed = 0;
  let clearBonus = 0;
  let popups = [];
  let sparkles = [];

  function buildEntities() {
    const list = [];
    for (const [x, y] of level.spawns.reflections) list.push(createReflection(x, y));
    for (const [x, y] of level.spawns.strings) list.push(createString(x, y));
    for (const [x, y] of level.spawns.bills) list.push(createBill(x, y));
    for (const [kind, x, y, min, max] of level.spawns.hazards) {
      list.push(createHazard(kind, x, y, min, max));
    }
    return list;
  }

  function updateCamera() {
    camX = clamp(Math.round(player.x - CAMERA_LEAD), 0, maxCamX);
  }

  function addPopup(text, x, y, color) {
    popups.push({ text, x, y, life: 1, color });
  }

  function addSparkles(x, y, color = '#e8c04a') {
    for (let i = 0; i < 6; i++) {
      sparkles.push({
        x,
        y,
        vx: (rng() - 0.5) * 80,
        vy: -20 - rng() * 50,
        life: 0.3,
        color,
      });
    }
  }

  function enter() {
    // A fresh level never inherits presses latched during the previous one.
    dropActionInputs(game.input);
    if (game.input) game.input.consume('pause');
    entities = buildEntities();
    player.x = SPAWN_X;
    player.y = GROUND_TOP - PLAYER_H;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    mode = 'play';
    facing = 1;
    anim = 'cat_idle';
    animTime = 0;
    worldTime = 0;
    pounceTimer = 0;
    pounceElapsed = 0;
    invulnTimer = 0;
    flopTimer = 0;
    clearTimer = 0;
    nameTimer = NAME_CARD_TIME;
    timeRemaining = level.parTime;
    respawnX = SPAWN_X;
    checkpointsPassed = 0;
    clearBonus = 0;
    popups = [];
    sparkles = [];
    updateCamera();
  }

  function startFlop() {
    if (mode !== 'play') return;
    mode = 'flop';
    flopTimer = FLOP_TIME;
    pounceTimer = 0;
    player.vx = 0;
    game.score.addFlop();
    addPopup('-250', player.x + PLAYER_W / 2 - camX, player.y - 10, '#c0392b');
  }

  function respawn() {
    player.x = respawnX;
    player.y = GROUND_TOP - PLAYER_H;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    game.meter.refill(100);
    invulnTimer = INVULN_TIME;
    mode = 'play';
    updateCamera();
  }

  function startClear() {
    if (mode !== 'play') return;
    mode = 'clear';
    clearTimer = CLEAR_TIME;
    player.vx = 0;
    pounceTimer = 0;
    clearBonus = Math.max(0, Math.floor(timeRemaining));
    game.score.addTimeBonus(clearBonus);
  }

  function isPouncing() {
    return pounceTimer > 0;
  }

  function nearActive(entity) {
    return entity.x > camX - ACTIVE_RANGE && entity.x < camX + SCREEN_W + ACTIVE_RANGE;
  }

  function nearbySolids() {
    return level.solids.filter(
      (s) => s.x + s.w > player.x - 96 && s.x < player.x + PLAYER_W + 96,
    );
  }

  function handleCollisions() {
    const pouncing = isPouncing();
    for (const e of entities) {
      if (!e.alive || !nearActive(e)) continue;
      if (!aabbOverlap(player, e)) continue;

      if (e.type === 'reflection') {
        if (!pouncing) continue;
        e.alive = false;
        game.score.addCatch();
        addSparkles(e.x + e.w / 2, e.y + e.h / 2);
        if (game.score.combo >= 2) {
          addPopup(comboLabel(game.score.combo), player.x + PLAYER_W / 2 - camX, player.y - 12);
        }
      } else if (e.type === 'string') {
        e.alive = false;
        game.meter.refill(STRING_REFILL);
        addSparkles(e.x + e.w / 2, e.y + e.h / 2, '#5aa15a');
        addPopup('+STRING', player.x + PLAYER_W / 2 - camX, player.y - 12, '#5aa15a');
      } else if (e.type === 'bill') {
        e.alive = false;
        game.score.addBill();
        addSparkles(e.x + e.w / 2, e.y + e.h / 2, '#2ecc71');
        addPopup('DOUBLE!', player.x + PLAYER_W / 2 - camX, player.y - 12, '#2ecc71');
      } else if (e.type === 'hazard' && invulnTimer <= 0) {
        game.meter.damage(HAZARD_DAMAGE);
        invulnTimer = INVULN_TIME;
        addPopup('-20', player.x + PLAYER_W / 2 - camX, player.y - 12, '#c0392b');
      }
    }
  }

  function chooseAnim() {
    if (mode === 'flop') return 'cat_flop';
    if (mode === 'clear') return 'cat_victory';
    if (isPouncing()) return 'cat_pounce';
    if (!player.onGround) return 'cat_jump';
    if (Math.abs(player.vx) > 1) return 'cat_run';
    const pcx = player.x + PLAYER_W / 2;
    const pcy = player.y + PLAYER_H / 2;
    const near = entities.some(
      (e) =>
        e.alive &&
        e.type === 'reflection' &&
        Math.hypot(e.x + e.w / 2 - pcx, e.y + e.h / 2 - pcy) < WIGGLE_RANGE,
    );
    return near ? 'cat_wiggle' : 'cat_idle';
  }

  function setAnim(next) {
    if (next === anim) return;
    anim = next;
    animTime = 0;
  }

  function updateEffects(dt) {
    for (const p of popups) {
      p.y -= 18 * dt;
      p.life -= dt / 0.9;
    }
    popups = popups.filter((p) => p.life > 0);

    for (const s of sparkles) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 220 * dt;
      s.life -= dt;
    }
    sparkles = sparkles.filter((s) => s.life > 0);
  }

  function updatePlay(dt, input) {
    if (isPouncing()) {
      // Mid-pounce: input isn't read, so presses must not survive to replay.
      dropActionInputs(input);
      pounceTimer -= dt;
      pounceElapsed += dt;
      player.vx = facing * POUNCE_VX;
      if (pounceTimer <= 0 || (player.onGround && pounceElapsed > POUNCE_MIN_AIR)) {
        pounceTimer = 0;
        player.vx = 0;
      }
    } else {
      player.vx = 0;
      if (input.state.left) {
        player.vx -= MOVE_SPEED;
        facing = -1;
      }
      if (input.state.right) {
        player.vx += MOVE_SPEED;
        facing = 1;
      }

      if (input.justPressed('jump')) {
        input.consume('jump');
        if (player.onGround) player.vy = JUMP_VY;
      }

      if (input.justPressed('pounce')) {
        input.consume('pounce');
        pounceTimer = POUNCE_TIME;
        pounceElapsed = 0;
        player.vx = facing * POUNCE_VX;
        player.vy = POUNCE_VY;
      }
    }

    stepBody(player, dt, nearbySolids());
    player.x = clamp(player.x, 0, level.widthPx - PLAYER_W);

    for (const e of entities) {
      if (!e.alive || !nearActive(e)) continue;
      e.update(dt, { player, rng });
    }

    handleCollisions();

    game.meter.tick(dt);
    game.score.tick(dt);
    timeRemaining = Math.max(0, timeRemaining - dt);
    if (invulnTimer > 0) invulnTimer -= dt;

    while (
      checkpointsPassed < level.checkpoints.length &&
      player.x >= level.checkpoints[checkpointsPassed]
    ) {
      respawnX = level.checkpoints[checkpointsPassed];
      checkpointsPassed += 1;
      addPopup('CHECKPOINT', player.x + PLAYER_W / 2 - camX, player.y - 20, '#7ec8e3');
    }

    updateCamera();

    if (player.y > PIT_Y || game.meter.isEmpty()) {
      startFlop();
      return;
    }
    if (player.x > level.widthPx - END_ZONE) startClear();
  }

  function update(dt, input) {
    const wasPaused = mode === 'paused';
    if (input.justPressed('pause')) {
      input.consume('pause');
      if (mode === 'play') mode = 'paused';
      else if (mode === 'paused') mode = 'play';
    }

    // Only the not-pouncing play branch reads jump/pounce. Anything else this
    // frame — paused, just-unpaused, flopping, clear card — must throw the
    // press away rather than let it latch for a later frame or a later level.
    if (mode !== 'play' || wasPaused) dropActionInputs(input);

    if (mode === 'paused') return;

    if (nameTimer > 0) nameTimer -= dt;
    animTime += dt;
    worldTime += dt;

    if (mode === 'flop') {
      flopTimer -= dt;
      updateEffects(dt);
      setAnim(chooseAnim());
      if (flopTimer <= 0) respawn();
    } else if (mode === 'clear') {
      clearTimer -= dt;
      updateEffects(dt);
      setAnim(chooseAnim());
      // Fire the transition last: onLevelEnd may swap this scene out.
      if (clearTimer <= 0 && typeof game.onLevelEnd === 'function') game.onLevelEnd(game);
    } else {
      updatePlay(dt, input);
      updateEffects(dt);
      setAnim(chooseAnim());
    }
  }

  function render(ctx) {
    drawSky(ctx, level.skyColors);
    drawParallax(ctx, level.parallax, camX);
    drawSolids(ctx, level.solids, camX, levelIndex);

    for (const e of entities) {
      if (!e.alive) continue;
      const sx = Math.round(e.x - camX);
      if (sx < -32 || sx > SCREEN_W + 32) continue;
      const name = e.type === 'hazard' ? e.kind : e.type;
      const frame = Math.floor(worldTime / 0.2);
      drawSprite(ctx, name, frame, sx, Math.round(e.y));
    }

    drawSparkles(ctx, sparkles, camX);

    // Flash 4 frames on / 4 off while invulnerable.
    const flashing = invulnTimer > 0 && Math.floor(invulnTimer * 15) % 2 === 0;
    if (!flashing) {
      const frameTime = ANIM_FRAME_TIME[anim] || 0.15;
      drawSprite(
        ctx,
        anim,
        Math.floor(animTime / frameTime),
        Math.round(player.x - camX) + SPRITE_DX,
        Math.round(player.y) + SPRITE_DY,
        facing < 0,
      );
    }

    let message = null;
    let messageSub = null;
    if (mode === 'clear') {
      message = 'LEVEL CLEAR';
      messageSub = `TIME BONUS ${clearBonus * 10}`;
    } else if (mode === 'paused') {
      message = 'PAUSED';
    }

    drawHUD(ctx, {
      points: game.score.points,
      meterValue: game.meter.value,
      timeRemaining,
      levelName: level.name,
      levelSubtitle: level.subtitle,
      nameTimer,
      popups,
      message,
      messageSub,
    });
  }

  return {
    enter,
    update,
    render,
    // Exposed for debugging / future scenes (the boss scene needs the level).
    level,
    levelIndex,
    get player() {
      return player;
    },
    get entities() {
      return entities;
    },
    /** Read-only snapshot of scene state; handy for debugging and QA. */
    debug() {
      return { mode, anim, facing, camX, timeRemaining, respawnX, checkpointsPassed, invulnTimer };
    },
  };
}
