// Bootstrap: builds the shared `game` object, wires engine + input, and boots
// straight into a level. The title screen and full flow arrive in Task 9.
//
// Flow seams (both live here, nowhere else):
//   level cleared      -> game.onLevelEnd(game)       -> that level's boss
//   reflection trapped -> game.onBossContained(game)  -> the next level
// Task 9 replaces the L3 branch of onBossContained with the initials scene.

import { createEngine } from './engine.js';
import { createInput } from './input.js';
import { createScore } from './scoring.js';
import { createMeter } from './stringMeter.js';
import { createLevelScene } from './scenes.js';
import { createBossScene } from './bossScene.js';
import { LEVELS } from './levels.js';
import { createAudio } from './audio.js';
import { MUTE_HIT_BOX } from './render.js';

const WIDTH = 320;
const HEIGHT = 180;

function resize() {
  const scale = Math.max(1, Math.floor(Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT)));
  document.documentElement.style.setProperty('--s', String(scale));
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(window.location.search);

/** `?level=1..3` — dev shortcut for jumping straight into a stage. */
function requestedLevelIndex() {
  const raw = params.get('level');
  if (raw === null) return 0;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return 0;
  return Math.min(LEVELS.length - 1, Math.max(0, n - 1));
}

/** `?boss=1` — dev shortcut for booting straight into that level's boss fight. */
function bossRequested() {
  const raw = params.get('boss');
  return raw !== null && raw !== '0' && raw !== 'false';
}

const canvas = document.getElementById('game');
const input = createInput(canvas);
const engine = createEngine(canvas, input);

const game = {
  score: createScore(),
  meter: createMeter(),
  levelIndex: requestedLevelIndex(),
  audio: createAudio(),
  input,
  engine,
  scene: null,
  onLevelEnd: null,
  onBossContained: null,
};

// Mobile autoplay policy: the AudioContext can only start/resume from inside
// a user gesture handler. Wire unlock() to the very first pointerdown or
// keydown anywhere on the page; `{ once: true }` means each listener fires
// at most once, and unlock() itself is idempotent (safe if both fire).
window.addEventListener('pointerdown', () => game.audio.unlock(), { once: true });
window.addEventListener('keydown', () => game.audio.unlock(), { once: true });

// `M` toggles mute. Kept as a standalone listener here (rather than folded
// into input.js's KEY_MAP/ACTIONS) since mute isn't a gameplay action scenes
// read every frame — it's a one-shot side effect on the audio object.
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') game.audio.toggleMute();
});

// HUD mute icon: a small canvas-corner tap target (see render.js's
// MUTE_HIT_BOX). The canvas is drawn at a fixed 320x180 internal resolution
// and scaled up via CSS transform, so pointer coordinates are mapped back
// through the canvas's on-screen rect before hit-testing.
canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * WIDTH;
  const y = ((e.clientY - rect.top) / rect.height) * HEIGHT;
  if (
    x >= MUTE_HIT_BOX.x &&
    x <= MUTE_HIT_BOX.x + MUTE_HIT_BOX.w &&
    y >= MUTE_HIT_BOX.y &&
    y <= MUTE_HIT_BOX.y + MUTE_HIT_BOX.h
  ) {
    game.audio.toggleMute();
  }
});

function startLevel(index) {
  game.levelIndex = index;
  game.meter.refill(100);
  game.scene = createLevelScene(game, index);
  engine.setScene(game.scene);
}

function startBoss(index) {
  game.levelIndex = index;
  game.scene = createBossScene(game, index);
  engine.setScene(game.scene);
}

// Clearing a level hands off to that level's boss.
game.onLevelEnd = (g) => {
  startBoss(g.levelIndex);
};

// Containing a boss advances to the next level. Task 9 sends the L3 boss to
// the initials/leaderboard scene instead of wrapping.
game.onBossContained = (g) => {
  startLevel((g.levelIndex + 1) % LEVELS.length);
};

if (bossRequested()) startBoss(game.levelIndex);
else startLevel(game.levelIndex);
engine.start();

// Handy during development (and for the boss/flow tasks): inspect live state
// from the console.
window.talisker = { game, engine, input };
