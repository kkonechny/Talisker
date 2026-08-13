// Boss scene: the single-screen arena where Talisker corners a reflection.
// Browser-only glue (it draws) — all of the boss's behaviour lives in the pure
// js/boss.js, exactly like the level scene leans on physics/entities/scoring.
//
// Split out of js/scenes.js purely for file size; it follows the same shape:
// `createBossScene(game, levelIndex)` -> `{ enter, update, render }`, and it
// leaves through a single seam, `game.onBossContained(game)`.
//
// Sequence: intro (2s dim + banner) -> fight -> victory (boss falls, cat walks
// over) -> CONTAINED! card (2s) -> onBossContained. A flop (empty meter) never
// ends the fight: Talisker respawns at the arena entrance and the boss keeps
// whatever size it had been beaten down to.

import { LEVELS, GROUND_TOP, SCREEN_W, SCREEN_H } from './levels.js';
import {
  stepBody,
  aabbOverlap,
  MOVE_SPEED,
  JUMP_VY,
  POUNCE_VX,
  POUNCE_VY,
} from './physics.js';
import { createReflection, HAZARD_DAMAGE } from './entities.js';
import {
  createBoss,
  BOSS_BANNER_TEXT,
  BOSS_START_SIZE,
  BOSS_CONTAIN_SIZE,
} from './boss.js';
import { bossBonus } from './scoring.js';
import { drawSprite } from './sprites.js';
import { drawSky, drawParallax, drawSolids, drawHUD, drawSparkles } from './render.js';
import {
  PLAYER_W,
  PLAYER_H,
  SPRITE_DX,
  SPRITE_DY,
  POUNCE_TIME,
  POUNCE_MIN_AIR,
  INVULN_TIME,
  FLOP_TIME,
  ANIM_FRAME_TIME,
  mulberry32,
  clamp,
  comboLabel,
  dropActionInputs,
  stepPopups,
  stepSparkles,
} from './sceneShared.js';

const INTRO_TIME = 2;
const CARD_TIME = 2;
/** Post-hit knockback so one pounce can never land two hits. */
const HIT_BOUNCE_TIME = 0.3;
const HIT_BOUNCE_VX = 140;
const HIT_BOUNCE_VY = -110;
const VICTORY_MAX = 3.5; // fail-safe so the walk-over can never stall
const BOSS_FALL_VY = 90;
const MAX_MINIONS = 8;
/** Disco's total minion spawns for the whole fight — closes unbounded score farming. */
const MAX_MINION_SPAWNS_PER_FIGHT = 20;

/** Where Talisker enters (and re-enters) the arena. */
const ARENA_SPAWN_X = 24;

/** Flat ground plus two dodging/launch platforms. Single screen, no scroll. */
const ARENA_SOLIDS = [
  { x: 0, y: GROUND_TOP, w: SCREEN_W, h: SCREEN_H - GROUND_TOP },
  { x: 40, y: 108, w: 56, h: 8 },
  { x: 224, y: 108, w: 56, h: 8 },
];

/** Blob tints: [core, mid, outer]. Disco flickers through the rainbow instead. */
const TINTS = {
  prism: ['#fdf6ec', '#9fd8f0', '#3f8fc4'],
  disco: ['#fdf6ec', '#e8c04a', '#a86ad0'],
  glare: ['#fff0cf', '#f2a65a', '#c0392b'],
};
const DISCO_CYCLE = ['#e35d6a', '#e8c04a', '#5aa15a', '#7ec8e3', '#a86ad0'];

const BLOB_VERTS = 11;

/** Deterministic 0..1 hash — the blob jitters without ever calling Math.random. */
function hash01(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createBossScene(game, levelIndex) {
  const level = LEVELS[levelIndex];
  if (!level) throw new Error(`bossScene: no level at index ${levelIndex}`);

  const rng = mulberry32(levelIndex + 101);
  // Same formula the score itself uses, so the card can never claim a number
  // the player was not actually paid.
  const bonus = bossBonus(levelIndex);

  const player = {
    x: ARENA_SPAWN_X,
    y: GROUND_TOP - PLAYER_H,
    w: PLAYER_W,
    h: PLAYER_H,
    vx: 0,
    vy: 0,
    onGround: true,
  };

  // Built in enter(), like the level scene's entities — never before.
  let boss = null;
  let mode = 'intro'; // intro | fight | flop | victory | card | paused
  let facing = 1;
  let anim = 'cat_idle';
  let animTime = 0;
  let worldTime = 0;
  let introTimer = INTRO_TIME;
  let pounceTimer = 0;
  let pounceElapsed = 0;
  let pounceHitUsed = false;
  let bounceTimer = 0;
  let bounceVx = 0;
  let invulnTimer = 0;
  let flopTimer = 0;
  let victoryTimer = 0;
  let cardTimer = 0;
  let minions = [];
  let popups = [];
  let sparkles = [];
  let totalMinionsSpawned = 0;

  function addPopup(text, x, y, color) {
    popups.push({ text, x, y, life: 1, color });
  }

  function addSparkles(x, y, color = '#e8c04a', count = 6) {
    for (let i = 0; i < count; i++) {
      sparkles.push({
        x,
        y,
        vx: (rng() - 0.5) * 90,
        vy: -20 - rng() * 60,
        life: 0.3,
        color,
      });
    }
  }

  function enter() {
    // Never inherit a press latched during the level that led here.
    dropActionInputs(game.input);
    if (game.input) game.input.consume('pause');

    boss = createBoss(level.bossType, rng);
    player.x = ARENA_SPAWN_X;
    player.y = GROUND_TOP - PLAYER_H;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    game.meter.refill(100);

    mode = 'intro';
    facing = 1;
    anim = 'cat_idle';
    animTime = 0;
    worldTime = 0;
    introTimer = INTRO_TIME;
    pounceTimer = 0;
    pounceElapsed = 0;
    pounceHitUsed = false;
    bounceTimer = 0;
    invulnTimer = 0;
    flopTimer = 0;
    victoryTimer = 0;
    cardTimer = 0;
    minions = [];
    popups = [];
    sparkles = [];
    totalMinionsSpawned = 0;
    game.audio?.play('banner');
  }

  function isPouncing() {
    return pounceTimer > 0;
  }

  function startFlop() {
    if (mode !== 'fight') return;
    mode = 'flop';
    flopTimer = FLOP_TIME;
    pounceTimer = 0;
    bounceTimer = 0;
    player.vx = 0;
    game.score.addFlop();
    addPopup('-250', player.x + PLAYER_W / 2, player.y - 10, '#c0392b');
    game.audio?.play('flop');
  }

  /** Respawn at the entrance. The boss is untouched — its size carries over. */
  function respawn() {
    player.x = ARENA_SPAWN_X;
    player.y = GROUND_TOP - PLAYER_H;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    game.meter.refill(100);
    invulnTimer = INVULN_TIME;
    pounceHitUsed = false;
    mode = 'fight';
  }

  function startVictory() {
    mode = 'victory';
    victoryTimer = 0;
    pounceTimer = 0;
    bounceTimer = 0;
    player.vx = 0;
    minions = [];
    game.score.addBossBonus(levelIndex);
    addSparkles(boss.x, boss.y, '#fdf6ec', 14);
    addPopup(`+${bonus}`, boss.x, boss.y - 16, '#e8c04a');
    game.audio?.play('contain');
  }

  function startCard() {
    mode = 'card';
    cardTimer = CARD_TIME;
    player.vx = 0;
    addSparkles(boss.x, boss.y, '#e8c04a', 10);
    game.audio?.play('fanfare');
  }

  function collectMinions() {
    for (const spawn of boss.consumeMinionSpawns()) {
      // Always drain the boss's queue (never let it build up unconsumed),
      // but stop turning spawns into catchable minions once the fight's
      // total budget is spent — otherwise a fight left running indefinitely
      // against a vulnerable-but-unpounced disco boss can farm the catch
      // combo for unbounded score.
      if (totalMinionsSpawned >= MAX_MINION_SPAWNS_PER_FIGHT) continue;
      totalMinionsSpawned++;
      minions.push(createReflection(spawn.x, spawn.y, 34));
      if (minions.length > MAX_MINIONS) minions.shift();
    }
  }

  function handleBossHit() {
    if (!isPouncing() || pounceHitUsed || !boss.vulnerable) return;
    if (!aabbOverlap(player, boss.box())) return;
    if (!boss.onPounce()) return;

    pounceHitUsed = true;
    pounceTimer = 0;
    bounceTimer = HIT_BOUNCE_TIME;
    bounceVx = -facing * HIT_BOUNCE_VX;
    player.vx = bounceVx;
    player.vy = HIT_BOUNCE_VY;
    addSparkles(boss.x, boss.y, '#fdf6ec', 10);
    if (!boss.contained) addPopup('SHRINK!', boss.x, boss.y - 12, '#fdf6ec');
    game.audio?.play('hit');
  }

  function handleBeams() {
    if (invulnTimer > 0) return;
    for (const beam of boss.beams) {
      if (beam.telegraph) continue;
      if (!aabbOverlap(player, beam)) continue;
      game.meter.damage(HAZARD_DAMAGE);
      invulnTimer = INVULN_TIME;
      addPopup(`-${HAZARD_DAMAGE}`, player.x + PLAYER_W / 2, player.y - 12, '#c0392b');
      game.audio?.play('hurt');
      return;
    }
  }

  function handleMinions() {
    if (!isPouncing()) return;
    for (const m of minions) {
      if (!m.alive || !aabbOverlap(player, m)) continue;
      m.alive = false;
      game.score.addCatch();
      addSparkles(m.x + m.w / 2, m.y + m.h / 2);
      if (game.score.combo >= 2) {
        addPopup(comboLabel(game.score.combo), player.x + PLAYER_W / 2, player.y - 12);
      }
      game.audio?.play('catch');
    }
    minions = minions.filter((m) => m.alive);
  }

  function chooseAnim() {
    if (mode === 'flop') return 'cat_flop';
    if (mode === 'card') return 'cat_victory';
    if (isPouncing()) return 'cat_pounce';
    if (!player.onGround) return 'cat_jump';
    if (Math.abs(player.vx) > 1) return 'cat_run';
    if (mode === 'fight' && boss.vulnerable) return 'cat_wiggle';
    return 'cat_idle';
  }

  function setAnim(next) {
    if (next === anim) return;
    anim = next;
    animTime = 0;
  }

  function updateEffects(dt) {
    popups = stepPopups(popups, dt);
    sparkles = stepSparkles(sparkles, dt);
  }

  function updateFight(dt, input) {
    boss.update(dt, player);
    collectMinions();

    if (bounceTimer > 0) {
      // Knocked back off a hit: input is ignored, so it must not latch.
      dropActionInputs(input);
      bounceTimer -= dt;
      player.vx = bounceVx;
      if (bounceTimer <= 0) player.vx = 0;
    } else if (isPouncing()) {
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
        pounceHitUsed = false;
        player.vx = facing * POUNCE_VX;
        player.vy = POUNCE_VY;
      }
    }

    stepBody(player, dt, ARENA_SOLIDS);
    player.x = clamp(player.x, 0, SCREEN_W - PLAYER_W);

    for (const m of minions) m.update(dt, { player, rng });

    handleBossHit();
    handleMinions();
    handleBeams();

    game.meter.tick(dt);
    game.score.tick(dt);
    if (invulnTimer > 0) invulnTimer -= dt;

    if (boss.contained) {
      startVictory();
      return;
    }
    if (game.meter.isEmpty()) startFlop();
  }

  /**
   * Which way to walk to get off the platform underfoot (the nearer edge).
   * Aiming at the boss instead can stall the cat directly above it.
   */
  function dismountDir() {
    const feet = player.y + PLAYER_H;
    const under = ARENA_SOLIDS.find(
      (s) =>
        s.y !== GROUND_TOP &&
        Math.abs(s.y - feet) < 1.5 &&
        player.x + PLAYER_W > s.x &&
        player.x < s.x + s.w,
    );
    if (!under) return facing;
    const leftCost = player.x + PLAYER_W - under.x;
    const rightCost = under.x + under.w - player.x;
    return rightCost <= leftCost ? 1 : -1;
  }

  function updateVictory(dt) {
    victoryTimer += dt;

    // The beaten reflection sinks to the floor.
    const rest = GROUND_TOP - boss.size / 2;
    boss.y = Math.min(rest, boss.y + BOSS_FALL_VY * dt);
    boss.beams = [];
    const landed = boss.y >= rest - 0.5;

    // Talisker strolls over to trap it. The pose only reads right from the
    // arena floor, so while he is still up on a platform he keeps walking
    // (off the ledge if need be) instead of posing from above.
    const dx = boss.x - (player.x + PLAYER_W / 2);
    const onFloor = player.onGround && player.y + PLAYER_H >= GROUND_TOP - 0.5;
    let walkDir = 0;
    if (!onFloor) walkDir = dismountDir();
    else if (Math.abs(dx) > 12) walkDir = Math.sign(dx);

    player.vx = walkDir * MOVE_SPEED * 0.75;
    if (walkDir !== 0) facing = walkDir;
    stepBody(player, dt, ARENA_SOLIDS);
    player.x = clamp(player.x, 0, SCREEN_W - PLAYER_W);

    // Only strike the pose with all four paws on the floor.
    const posed = landed && onFloor && Math.abs(dx) <= 12;
    if (posed || victoryTimer >= VICTORY_MAX) startCard();
  }

  /** The card holds the pose, but gravity still applies (never freeze mid-air). */
  function settlePlayer(dt) {
    player.vx = 0;
    stepBody(player, dt, ARENA_SOLIDS);
  }

  function update(dt, input) {
    const wasPaused = mode === 'paused';
    if (input.justPressed('pause')) {
      input.consume('pause');
      if (mode === 'fight') mode = 'paused';
      else if (mode === 'paused') mode = 'fight';
    }

    // Only the not-pouncing fight branch reads jump/pounce; every other mode
    // this frame must throw the press away rather than let it latch.
    if (mode !== 'fight' || wasPaused) dropActionInputs(input);

    if (mode === 'paused') return;

    animTime += dt;
    worldTime += dt;

    if (mode === 'intro') {
      introTimer -= dt;
      // The boss drifts down into the arena while the banner holds.
      const t = clamp(1 - introTimer / INTRO_TIME, 0, 1);
      boss.y = -40 + (92 + 40) * (t * t * (3 - 2 * t));
      updateEffects(dt);
      setAnim(chooseAnim());
      if (introTimer <= 0) mode = 'fight';
      return;
    }

    if (mode === 'flop') {
      // The boss is frozen mid-flop so nobody respawns into a live beam; its
      // size (and the fight) carry straight on.
      flopTimer -= dt;
      updateEffects(dt);
      setAnim(chooseAnim());
      if (flopTimer <= 0) respawn();
      return;
    }

    if (mode === 'victory') {
      updateVictory(dt);
      updateEffects(dt);
      setAnim(chooseAnim());
      return;
    }

    if (mode === 'card') {
      cardTimer -= dt;
      settlePlayer(dt);
      updateEffects(dt);
      setAnim(chooseAnim());
      // Fire the transition last: onBossContained swaps this scene out.
      if (cardTimer <= 0 && typeof game.onBossContained === 'function') {
        game.onBossContained(game);
      }
      return;
    }

    updateFight(dt, input);
    updateEffects(dt);
    setAnim(chooseAnim());
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------

  function bossTints(frame) {
    if (boss.type !== 'disco') return TINTS[boss.type];
    return [
      '#fdf6ec',
      DISCO_CYCLE[frame % DISCO_CYCLE.length],
      DISCO_CYCLE[(frame + 2) % DISCO_CYCLE.length],
    ];
  }

  /** A jagged light-blob: 11 vertices, radius jittered from a frame hash. */
  function blobPath(ctx, radius, frame, seed) {
    ctx.beginPath();
    for (let i = 0; i < BLOB_VERTS; i++) {
      const a = (i / BLOB_VERTS) * Math.PI * 2;
      const jitter = 0.66 + hash01(i * 7.3 + frame * 3.1 + seed) * 0.5;
      const r = radius * jitter;
      const px = boss.x + Math.cos(a) * r;
      const py = boss.y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawBoss(ctx) {
    const frame = Math.floor(worldTime * 20);
    const [core, mid, outer] = bossTints(frame);
    const r = boss.size / 2;
    const white = boss.flash > 0;

    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = white ? '#fdf6ec' : outer;
    blobPath(ctx, r * 1.25, frame, 0);
    ctx.fill();

    ctx.globalAlpha = 0.75;
    ctx.fillStyle = white ? '#fdf6ec' : mid;
    blobPath(ctx, r, frame, 40);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = white ? '#ffffff' : core;
    blobPath(ctx, r * 0.5, frame, 90);
    ctx.fill();
    ctx.restore();
  }

  function drawBeams(ctx) {
    const [core, mid] = bossTints(Math.floor(worldTime * 20));
    for (const beam of boss.beams) {
      ctx.save();
      if (beam.telegraph) {
        // Harmless warning: translucent and flashing.
        const pulse = Math.floor(worldTime * 12) % 2 === 0 ? 0.28 : 0.14;
        ctx.globalAlpha = pulse;
        ctx.fillStyle = mid;
        ctx.fillRect(Math.round(beam.x), Math.round(beam.y), Math.round(beam.w), Math.round(beam.h));
      } else {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = mid;
        ctx.fillRect(Math.round(beam.x), Math.round(beam.y), Math.round(beam.w), Math.round(beam.h));
        ctx.globalAlpha = 1;
        ctx.fillStyle = core;
        const inset = Math.max(1, Math.round(Math.min(beam.w, beam.h) * 0.3));
        if (beam.w >= beam.h) {
          ctx.fillRect(Math.round(beam.x), Math.round(beam.y + inset), Math.round(beam.w), inset);
        } else {
          ctx.fillRect(Math.round(beam.x + inset), Math.round(beam.y), inset, Math.round(beam.h));
        }
      }
      ctx.restore();
    }
  }

  /**
   * Top-right containment gauge: size 64 -> 16 reads full -> empty.
   * barY sits below render.js's MUTE_HIT_BOX (y: 0-20) so the two HUD
   * elements never paint over each other.
   */
  function drawSizeBar(ctx) {
    const barW = 60;
    const barX = SCREEN_W - barW - 4;
    const barY = 24;
    const span = BOSS_START_SIZE - BOSS_CONTAIN_SIZE;
    const frac = clamp((boss.size - BOSS_CONTAIN_SIZE) / span, 0, 1);
    ctx.fillStyle = '#20242e';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 6);
    ctx.fillStyle = '#4a4f5c';
    ctx.fillRect(barX, barY, barW, 4);
    ctx.fillStyle = boss.vulnerable ? '#e8c04a' : '#a86ad0';
    ctx.fillRect(barX, barY, Math.round(frac * barW), 4);
  }

  function render(ctx) {
    drawSky(ctx, level.skyColors);
    drawParallax(ctx, level.parallax, 0);
    drawSolids(ctx, ARENA_SOLIDS, 0, levelIndex);

    for (const m of minions) {
      if (!m.alive) continue;
      drawSprite(ctx, 'reflection', Math.floor(worldTime / 0.2), Math.round(m.x), Math.round(m.y));
    }

    drawBeams(ctx);
    if (mode !== 'intro') drawBoss(ctx);
    drawSparkles(ctx, sparkles, 0);

    const flashing = invulnTimer > 0 && Math.floor(invulnTimer * 15) % 2 === 0;
    if (!flashing) {
      const frameTime = ANIM_FRAME_TIME[anim] || 0.15;
      drawSprite(
        ctx,
        anim,
        Math.floor(animTime / frameTime),
        Math.round(player.x) + SPRITE_DX,
        Math.round(player.y) + SPRITE_DY,
        facing < 0,
      );
    }

    if (mode === 'intro') {
      // Dim the arena, then light the reflection on top of it: the boss is the
      // only bright thing in the room, and Talisker's eyes lock on to it.
      ctx.fillStyle = 'rgba(18,20,28,0.62)';
      ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
      drawBoss(ctx);
      const ex = Math.round(player.x) + (facing < 0 ? 3 : 13);
      const ey = Math.round(player.y) + 3;
      ctx.fillStyle = Math.floor(worldTime * 6) % 2 === 0 ? '#fdf6ec' : '#e8c04a';
      ctx.fillRect(ex, ey, 1, 1);
      ctx.fillRect(ex + 3, ey, 1, 1);
    }

    let message = null;
    let messageSub = null;
    if (mode === 'intro') {
      message = BOSS_BANNER_TEXT;
      messageSub = boss.name;
    } else if (mode === 'card') {
      message = 'CONTAINED!';
      messageSub = `BOSS BONUS ${bonus}`;
    } else if (mode === 'paused') {
      message = 'PAUSED';
    }

    drawHUD(ctx, {
      points: game.score.points,
      meterValue: game.meter.value,
      timeRemaining: null, // the boss fight is untimed
      levelName: level.name,
      levelSubtitle: level.subtitle,
      nameTimer: 0,
      popups,
      message,
      messageSub,
      muted: game.audio?.muted,
    });

    if (mode !== 'intro') drawSizeBar(ctx);
  }

  return {
    enter,
    update,
    render,
    level,
    levelIndex,
    get boss() {
      return boss;
    },
    get player() {
      return player;
    },
    get minions() {
      return minions;
    },
    /** Read-only snapshot; handy for console QA during a playtest. */
    debug() {
      return {
        mode,
        anim,
        facing,
        invulnTimer,
        bossPhase: boss.phase,
        bossSize: boss.size,
        bossVulnerable: boss.vulnerable,
        beams: boss.beams.length,
        minions: minions.length,
      };
    },
  };
}

export default createBossScene;
