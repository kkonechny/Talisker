// Bootstrap: builds the shared `game` object, wires engine + input, and
// drives the full flow: title -> L1 -> boss1 -> L2 -> boss2 -> L3 -> boss3 ->
// initials -> title (with the updated board), no wrap.
//
// Flow seams (all live here, nowhere else):
//   level cleared       -> game.onLevelEnd(game)       -> that level's boss
//   reflection trapped   -> game.onBossContained(game)  -> next level, or
//                           (after the last boss) the initials scene
//   title tapped/started -> game.onTitleStart(game)     -> fresh run, level 1
//   initials submitted   -> game.onInitialsSubmit(game) -> back to title

import { createEngine } from './engine.js';
import { createInput } from './input.js';
import { createScore } from './scoring.js';
import { createMeter } from './stringMeter.js';
import { createLevelScene } from './scenes.js';
import { createBossScene } from './bossScene.js';
import { createTitleScene, createInitialsScene } from './menuScenes.js';
import { LEVELS } from './levels.js';
import { createAudio } from './audio.js';
import { MUTE_HIT_BOX, PAUSE_HIT_BOX } from './render.js';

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

/** Whether `?level=` was explicitly given (vs. just defaulting to index 0). */
function levelRequested() {
  return params.get('level') !== null;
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
  // The title/initials scenes hit-test their own pointer taps (start button,
  // per-letter arrows) with the same canvas-scale math main.js uses for the
  // mute icon below, so they need the element itself.
  canvas,
  scene: null,
  onLevelEnd: null,
  onBossContained: null,
  onTitleStart: null,
  onInitialsSubmit: null,
  // Set true when the run was booted via a dev shortcut (`?level=`/`?boss=`)
  // rather than a normal title-screen start. A dev run's score is never
  // real, so it must never reach the leaderboard — see onBossContained.
  devRun: false,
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
    return;
  }

  // HUD pause icon: touch-only mirror of the P/Escape key (see render.js's
  // PAUSE_HIT_BOX). A same-frame press+release synthesizes a tap — the level
  // and boss scenes both read pause via input.justPressed('pause'), exactly
  // like a quick keyboard press.
  if (
    x >= PAUSE_HIT_BOX.x &&
    x <= PAUSE_HIT_BOX.x + PAUSE_HIT_BOX.w &&
    y >= PAUSE_HIT_BOX.y &&
    y <= PAUSE_HIT_BOX.y + PAUSE_HIT_BOX.h
  ) {
    input.press('pause', 'hud:pause-tap');
    input.release('pause', 'hud:pause-tap');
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

function showTitle() {
  game.scene = createTitleScene(game);
  engine.setScene(game.scene);
}

function showInitials() {
  game.scene = createInitialsScene(game);
  engine.setScene(game.scene);
}

/** A fresh run: new score/meter, back to level 1. */
function startGame() {
  game.score = createScore();
  game.meter = createMeter();
  game.devRun = false;
  startLevel(0);
}

// Clearing a level hands off to that level's boss.
game.onLevelEnd = (g) => {
  startBoss(g.levelIndex);
};

// Containing a boss advances to the next level — except after the last
// boss (L3), which goes to the initials/leaderboard scene instead of
// wrapping back to level 1. A dev-param run (`?level=`/`?boss=`) never has a
// legitimate score, so it goes back to the title instead of the initials
// scene — no score submission.
game.onBossContained = (g) => {
  if (g.levelIndex >= LEVELS.length - 1) {
    if (g.devRun) {
      showTitle();
    } else {
      showInitials();
    }
  } else {
    startLevel(g.levelIndex + 1);
  }
};

// Tapping/pressing start on the title screen begins a fresh run.
// `g` is unused (startGame() closes over `game` directly) but the seam
// still takes it, matching onLevelEnd/onBossContained/onInitialsSubmit.
game.onTitleStart = (g) => startGame();

// Submitting initials returns to the title screen, which re-reads the
// (now updated) local board on its own enter().
game.onInitialsSubmit = () => showTitle();

const usingDevParams = bossRequested() || levelRequested();
game.devRun = usingDevParams;

if (bossRequested()) {
  startBoss(game.levelIndex);
} else if (levelRequested()) {
  startLevel(game.levelIndex);
} else {
  showTitle();
}
engine.start();

// Handy during development (and for the boss/flow tasks): inspect live state
// from the console. Gated behind a dev param (`?level=`/`?boss=`) so a normal
// player load never gets a debug handle hanging off `window`.
if (usingDevParams) {
  window.talisker = { game, engine, input };
}
