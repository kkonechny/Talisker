// Browser-only drawing helpers for the level scene: sky, procedural parallax
// silhouettes, terrain and HUD. Kept out of scenes.js so the scene file stays
// about game logic. Everything here is deterministic (a cheap hash, never
// Math.random) so the skyline looks the same every run.

import { drawSprite } from './sprites.js';

const SCREEN_W = 320;
const SCREEN_H = 180;

/** Baseline (horizon) y for each parallax layer, far to near. */
const LAYER_BASE_Y = [96, 118, 140];

/** Terrain colors per level index; purely a render concern. */
const TERRAIN = [
  { top: '#8a9a7a', body: '#4f5a48', edge: '#39412f' }, // seawall
  { top: '#a9a49a', body: '#6b6862', edge: '#4a4843' }, // market concrete
  { top: '#d8b98a', body: '#8a6f4e', edge: '#5f4b34' }, // beach sand
];

/** Deterministic 0..1 hash so silhouettes never shimmer between frames. */
function hash01(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function drawSky(ctx, skyColors) {
  const gradient = ctx.createLinearGradient(0, 0, 0, SCREEN_H);
  const last = skyColors.length - 1;
  skyColors.forEach((color, i) => gradient.addColorStop(last === 0 ? 0 : i / last, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
}

function drawMountains(ctx, offset, baseY, amp) {
  ctx.beginPath();
  ctx.moveTo(0, SCREEN_H);
  for (let x = 0; x <= SCREEN_W; x += 4) {
    const w = x + offset;
    const ridge =
      Math.abs(Math.sin(w * 0.0090)) * 0.65 + Math.abs(Math.sin(w * 0.0210 + 1.3)) * 0.35;
    ctx.lineTo(x, Math.round(baseY - ridge * amp));
  }
  ctx.lineTo(SCREEN_W, SCREEN_H);
  ctx.closePath();
  ctx.fill();
}

function drawSea(ctx, offset, baseY, amp) {
  ctx.beginPath();
  ctx.moveTo(0, SCREEN_H);
  for (let x = 0; x <= SCREEN_W; x += 2) {
    const w = x + offset;
    const wave = Math.sin(w * 0.06) * 0.5 + Math.sin(w * 0.021 + 2.1) * 0.5;
    ctx.lineTo(x, Math.round(baseY - wave * amp));
  }
  ctx.lineTo(SCREEN_W, SCREEN_H);
  ctx.closePath();
  ctx.fill();

  // Glints: short light dashes riding the swell.
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#fdf6ec';
  const first = Math.floor(offset / 26);
  for (let i = first; i < first + 16; i++) {
    const x = Math.round(i * 26 + hash01(i) * 18 - offset);
    if (x < -6 || x > SCREEN_W) continue;
    const y = Math.round(baseY + 4 + hash01(i + 91) * 14);
    ctx.fillRect(x, y, 3 + Math.round(hash01(i + 7) * 3), 1);
  }
  ctx.restore();
}

function drawSkyline(ctx, offset, baseY, amp, color) {
  const step = 22;
  const first = Math.floor(offset / step) - 1;
  for (let i = first; i < first + SCREEN_W / step + 3; i++) {
    const x = Math.round(i * step - offset);
    const w = step - 4 - Math.round(hash01(i + 3) * 6);
    const h = Math.round(10 + hash01(i) * amp);
    ctx.fillStyle = color;
    ctx.fillRect(x, baseY - h, w, SCREEN_H - (baseY - h));

    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#fdf6ec';
    for (let wy = baseY - h + 3; wy < baseY - 2; wy += 5) {
      for (let wx = x + 2; wx < x + w - 1; wx += 4) {
        if (hash01(wx * 7 + wy * 13) > 0.55) ctx.fillRect(wx, wy, 1, 2);
      }
    }
    ctx.restore();
  }
}

function drawTrees(ctx, offset, baseY, amp, color) {
  const step = 18;
  const first = Math.floor(offset / step) - 1;
  ctx.fillStyle = color;
  ctx.fillRect(0, baseY, SCREEN_W, SCREEN_H - baseY);
  for (let i = first; i < first + SCREEN_W / step + 3; i++) {
    const x = Math.round(i * step - offset);
    const h = Math.round(amp + hash01(i) * amp);
    const halfW = 5 + Math.round(hash01(i + 17) * 4);
    ctx.beginPath();
    ctx.moveTo(x, baseY + 2);
    ctx.lineTo(x + halfW, baseY - h);
    ctx.lineTo(x + halfW * 2, baseY + 2);
    ctx.closePath();
    ctx.fill();
  }
}

function drawStalls(ctx, offset, baseY, amp, color) {
  const step = 46;
  const first = Math.floor(offset / step) - 1;
  for (let i = first; i < first + SCREEN_W / step + 3; i++) {
    const x = Math.round(i * step - offset);
    const h = Math.round(amp + hash01(i) * amp);
    const w = step - 8;
    ctx.fillStyle = color;
    ctx.fillRect(x, baseY - h, w, SCREEN_H - (baseY - h));
    // Striped awning.
    for (let s = 0; s < w; s += 8) {
      ctx.fillStyle = s % 16 === 0 ? '#f6ead8' : '#c0392b';
      ctx.fillRect(x + s, baseY - h - 4, Math.min(8, w - s), 4);
    }
  }
}

export function drawParallax(ctx, layers, camX) {
  layers.forEach((layer, i) => {
    const offset = camX * layer.speed;
    const baseY = LAYER_BASE_Y[Math.min(i, LAYER_BASE_Y.length - 1)];
    ctx.fillStyle = layer.color;
    switch (layer.kind) {
      case 'mountains':
        drawMountains(ctx, offset, baseY, layer.amplitude);
        break;
      case 'sea':
        drawSea(ctx, offset, baseY, layer.amplitude);
        break;
      case 'skyline':
        drawSkyline(ctx, offset, baseY, layer.amplitude, layer.color);
        break;
      case 'trees':
        drawTrees(ctx, offset, baseY, layer.amplitude, layer.color);
        break;
      case 'stalls':
        drawStalls(ctx, offset, baseY, layer.amplitude, layer.color);
        break;
      default:
        break;
    }
  });
}

export function drawSolids(ctx, solids, camX, levelIndex) {
  const skin = TERRAIN[levelIndex % TERRAIN.length];
  for (const s of solids) {
    const x = Math.round(s.x - camX);
    if (x > SCREEN_W || x + s.w < 0) continue;
    ctx.fillStyle = skin.body;
    ctx.fillRect(x, s.y, s.w, s.h);
    ctx.fillStyle = skin.top;
    ctx.fillRect(x, s.y, s.w, 2);
    ctx.fillStyle = skin.edge;
    ctx.fillRect(x, s.y + 2, s.w, 1);
    // Plank/brick ticks, deterministic from world position.
    ctx.fillStyle = skin.edge;
    for (let t = 0; t < s.w; t += 16) {
      ctx.fillRect(x + t, s.y + 3, 1, Math.min(5, s.h - 3));
    }
  }
}

/**
 * Shared retro text style: 8px monospace with a 1px dark drop-shadow so it
 * reads on any background. Exported so the title/initials screens (which
 * don't go through drawHUD) can match the in-level HUD's look.
 */
export function outlinedText(ctx, text, x, y, color = '#fdf6ec', align = 'left') {
  ctx.font = '8px monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  ctx.fillStyle = '#20242e';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

function meterColor(value) {
  if (value > 60) return '#5aa15a';
  if (value > 30) return '#e8c04a';
  return '#c0392b';
}

/**
 * Top-right mute tap target, in canvas-internal px. Scenes/main.js hit-test
 * pointerdown coordinates (mapped through the canvas's CSS scale) against
 * this box to toggle audio.
 */
export const MUTE_HIT_BOX = { x: SCREEN_W - 20, y: 0, w: 20, h: 20 };

/**
 * Small speaker glyph: an open arc when live, a red slash when muted.
 * Exported so scenes that don't call drawHUD (title, initials) can still
 * draw the same top-right mute icon main.js's global tap handler hit-tests.
 */
export function drawMuteIcon(ctx, muted) {
  const cx = SCREEN_W - 10;
  const cy = 10;
  ctx.save();
  ctx.fillStyle = 'rgba(32,36,46,0.55)';
  ctx.fillRect(MUTE_HIT_BOX.x, MUTE_HIT_BOX.y, MUTE_HIT_BOX.w, MUTE_HIT_BOX.h);

  ctx.fillStyle = '#fdf6ec';
  ctx.fillRect(cx - 6, cy - 2, 3, 4);
  ctx.beginPath();
  ctx.moveTo(cx - 3, cy - 2);
  ctx.lineTo(cx, cy - 5);
  ctx.lineTo(cx, cy + 5);
  ctx.lineTo(cx - 3, cy + 2);
  ctx.closePath();
  ctx.fill();

  if (muted) {
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 6);
    ctx.lineTo(cx + 6, cy + 6);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#5aa15a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx + 1, cy, 5, -0.6, 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Top-left pause tap target, in canvas-internal px — the touch-only mirror
 * of the P/Escape key. Sits just under the score/string-meter row so it
 * never overlaps them. Only drawn in the level/boss HUD (drawHUD), not the
 * title/initials screens, since pause isn't meaningful there.
 */
export const PAUSE_HIT_BOX = { x: 4, y: 23, w: 14, h: 14 };

/** Two vertical bars — the universal pause glyph, same drop-shadow style as outlinedText. */
function drawPauseIcon(ctx) {
  const { x, y, w, h } = PAUSE_HIT_BOX;
  ctx.save();
  ctx.fillStyle = 'rgba(32,36,46,0.55)';
  ctx.fillRect(x, y, w, h);
  const barW = 3;
  const gap = 2;
  const barH = 8;
  const barY = y + (h - barH) / 2;
  const leftX = x + w / 2 - gap / 2 - barW;
  const rightX = x + w / 2 + gap / 2;
  ctx.fillStyle = '#20242e';
  ctx.fillRect(leftX + 1, barY + 1, barW, barH);
  ctx.fillRect(rightX + 1, barY + 1, barW, barH);
  ctx.fillStyle = '#fdf6ec';
  ctx.fillRect(leftX, barY, barW, barH);
  ctx.fillRect(rightX, barY, barW, barH);
  ctx.restore();
}

/**
 * hud = { points, meterValue, timeRemaining, levelName, levelSubtitle,
 *         nameTimer, popups: [{x, y, text, life, color}],
 *         message, messageSub, muted }
 * `message` (with optional `messageSub`) draws the centered card used for
 * LEVEL CLEAR and PAUSED, and suppresses the level-name card.
 * `muted` (boolean) draws the top-right mute icon; omit/false renders it
 * in its "live" state.
 */
export function drawHUD(ctx, hud) {
  outlinedText(ctx, String(Math.floor(hud.points)).padStart(6, '0'), 4, 4);

  // String meter: tiny string icon + bar.
  drawSprite(ctx, 'string', 0, 4, 15);
  const barX = 17;
  const barY = 16;
  const barW = 52;
  ctx.fillStyle = '#20242e';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, 6);
  ctx.fillStyle = '#4a4f5c';
  ctx.fillRect(barX, barY, barW, 4);
  ctx.fillStyle = meterColor(hud.meterValue);
  ctx.fillRect(barX, barY, Math.max(0, Math.round((hud.meterValue / 100) * barW)), 4);

  // `timeRemaining: null` hides the clock entirely (the boss fight is untimed).
  if (hud.timeRemaining != null) {
    const seconds = Math.max(0, Math.ceil(hud.timeRemaining));
    const mm = Math.floor(seconds / 60);
    const ss = String(seconds % 60).padStart(2, '0');
    outlinedText(ctx, `${mm}:${ss}`, SCREEN_W / 2, 4, seconds <= 10 ? '#e8c04a' : '#fdf6ec', 'center');
  }

  // Level name card for the first couple of seconds (never on top of a card).
  if (hud.nameTimer > 0 && !hud.message) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, hud.nameTimer);
    outlinedText(ctx, hud.levelName, SCREEN_W / 2, 60, '#fdf6ec', 'center');
    outlinedText(ctx, hud.levelSubtitle, SCREEN_W / 2, 72, '#e8c04a', 'center');
    ctx.restore();
  }

  for (const p of hud.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    outlinedText(ctx, p.text, Math.round(p.x), Math.round(p.y), p.color || '#e8c04a', 'center');
    ctx.restore();
  }

  if (hud.message) {
    ctx.fillStyle = 'rgba(32,36,46,0.75)';
    ctx.fillRect(40, 66, SCREEN_W - 80, hud.messageSub ? 42 : 28);
    outlinedText(ctx, hud.message, SCREEN_W / 2, 74, '#fdf6ec', 'center');
    if (hud.messageSub) outlinedText(ctx, hud.messageSub, SCREEN_W / 2, 90, '#e8c04a', 'center');
  }

  drawMuteIcon(ctx, Boolean(hud.muted));
  drawPauseIcon(ctx);
}

export function drawSparkles(ctx, sparkles, camX) {
  for (const s of sparkles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, s.life / 0.3));
    ctx.fillStyle = s.color;
    ctx.fillRect(Math.round(s.x - camX), Math.round(s.y), 1, 1);
    ctx.restore();
  }
}
