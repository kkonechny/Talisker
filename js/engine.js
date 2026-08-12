// Fixed-timestep game loop + scene switching. Browser-only (uses
// requestAnimationFrame / document.hidden) — exempt from the pure-logic
// "no window/document" rule.

const STEP = 1 / 60;
const MAX_ACCUMULATED = 0.25;

export function createEngine(canvas) {
  const ctx = canvas.getContext('2d');

  let scene = null;
  let input = null;
  let accumulator = 0;
  let lastTime = null;
  let running = false;

  function setScene(nextScene) {
    scene = nextScene;
    if (scene && typeof scene.enter === 'function') {
      scene.enter();
    }
  }

  function frame(time) {
    if (!running) return;
    requestAnimationFrame(frame);

    if (lastTime === null) {
      lastTime = time;
      return;
    }

    let delta = (time - lastTime) / 1000;
    lastTime = time;
    if (delta > MAX_ACCUMULATED) delta = MAX_ACCUMULATED;

    if (!document.hidden) {
      accumulator += delta;
      if (accumulator > MAX_ACCUMULATED) accumulator = MAX_ACCUMULATED;
      while (accumulator >= STEP) {
        if (scene) scene.update(STEP, input);
        accumulator -= STEP;
      }
    }

    if (scene) scene.render(ctx);
  }

  // `input` is the object returned by createInput(); the engine threads it
  // through to scene.update(dt, input) every step.
  function start(inputSource) {
    if (running) return;
    input = inputSource;
    running = true;
    lastTime = null;
    accumulator = 0;
    requestAnimationFrame(frame);
  }

  return { setScene, start };
}
