// Bootstrap: wires engine + input together and runs a placeholder test
// scene (gray sky, a square driven by input, FPS counter) so Task 1 can be
// verified end-to-end before real scenes exist.

import { createEngine } from './engine.js';
import { createInput } from './input.js';

const WIDTH = 320;
const HEIGHT = 180;
const SQUARE_SIZE = 12;
const SPEED = 80; // px/sec at internal resolution

function resize() {
  const scale = Math.max(1, Math.floor(Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT)));
  document.documentElement.style.setProperty('--s', String(scale));
}
window.addEventListener('resize', resize);
resize();

const testScene = {
  x: (WIDTH - SQUARE_SIZE) / 2,
  y: (HEIGHT - SQUARE_SIZE) / 2,
  fps: 0,
  frameCount: 0,
  lastFpsTime: 0,

  enter() {
    this.x = (WIDTH - SQUARE_SIZE) / 2;
    this.y = (HEIGHT - SQUARE_SIZE) / 2;
    this.lastFpsTime = performance.now();
  },

  update(dt, input) {
    if (input.state.left) this.x -= SPEED * dt;
    if (input.state.right) this.x += SPEED * dt;
    if (input.state.jump) this.y -= SPEED * dt;
    if (input.state.pounce) this.y += SPEED * dt;
    this.x = Math.max(0, Math.min(WIDTH - SQUARE_SIZE, this.x));
    this.y = Math.max(0, Math.min(HEIGHT - SQUARE_SIZE, this.y));
  },

  render(ctx) {
    ctx.fillStyle = '#8fb8d8';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.fillStyle = '#202030';
    ctx.fillRect(this.x, this.y, SQUARE_SIZE, SQUARE_SIZE);

    this.frameCount++;
    const now = performance.now();
    const elapsed = now - this.lastFpsTime;
    if (elapsed >= 500) {
      this.fps = (this.frameCount * 1000) / elapsed;
      this.frameCount = 0;
      this.lastFpsTime = now;
    }

    ctx.fillStyle = '#fff';
    ctx.font = '8px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(`FPS: ${this.fps.toFixed(0)}`, 4, 4);
  },
};

const canvas = document.getElementById('game');
const input = createInput(canvas);
const engine = createEngine(canvas, input);

engine.setScene(testScene);
engine.start();
