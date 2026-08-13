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
  audio: null, // Task 8
  input,
  engine,
  scene: null,
  onLevelEnd: null,
  onBossContained: null,
};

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
