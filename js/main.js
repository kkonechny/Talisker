// Bootstrap: builds the shared `game` object, wires engine + input, and boots
// straight into a level. The title screen and full flow arrive in Task 9; the
// boss scene hooks into `game.onLevelEnd` in Task 7.

import { createEngine } from './engine.js';
import { createInput } from './input.js';
import { createScore } from './scoring.js';
import { createMeter } from './stringMeter.js';
import { createLevelScene } from './scenes.js';
import { LEVELS } from './levels.js';

const WIDTH = 320;
const HEIGHT = 180;

function resize() {
  const scale = Math.max(1, Math.floor(Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT)));
  document.documentElement.style.setProperty('--s', String(scale));
}
window.addEventListener('resize', resize);
resize();

/** `?level=1..3` — dev shortcut for jumping straight into a stage. */
function requestedLevelIndex() {
  const raw = new URLSearchParams(window.location.search).get('level');
  if (raw === null) return 0;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return 0;
  return Math.min(LEVELS.length - 1, Math.max(0, n - 1));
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
};

function startLevel(index) {
  game.levelIndex = index;
  game.meter.refill(100);
  game.scene = createLevelScene(game, index);
  engine.setScene(game.scene);
}

// The single transition seam. Task 7 replaces this body with
// "boss scene -> then advance"; nothing in scenes.js needs to change.
game.onLevelEnd = (g) => {
  startLevel((g.levelIndex + 1) % LEVELS.length);
};

startLevel(game.levelIndex);
engine.start();

// Handy during development (and for the boss/flow tasks): inspect live state
// from the console.
window.talisker = { game, engine, input };
