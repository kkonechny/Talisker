// Unified keyboard + touch input. Browser-only (uses window/document) —
// exempt from the pure-logic "no window/document" rule.

const KEY_MAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'jump',
  ArrowUp: 'jump',
  KeyW: 'jump',
  ShiftLeft: 'pounce',
  ShiftRight: 'pounce',
  KeyX: 'pounce',
  KeyP: 'pause',
  Escape: 'pause',
};

const ACTIONS = ['left', 'right', 'jump', 'pounce', 'pause'];

const TOUCH_BUTTONS = {
  'btn-left': 'left',
  'btn-right': 'right',
  'btn-jump': 'jump',
  'btn-pounce': 'pounce',
};

export function createInput(canvas) {
  const state = { left: false, right: false, jump: false, pounce: false, pause: false };
  const justPressedSet = new Set();
  // Every physical source (a held key, a held touch pointer) currently
  // asserting an action, keyed by action name. state[action] is true iff its
  // set is non-empty — this lets keyboard and touch combine safely, and lets
  // multiple simultaneous touches on the same button (multi-touch) not
  // clobber each other on release.
  const activeSources = new Map(ACTIONS.map((name) => [name, new Set()]));

  function press(action, sourceId) {
    const sources = activeSources.get(action);
    if (!sources) return;
    const wasInactive = sources.size === 0;
    sources.add(sourceId);
    if (wasInactive) {
      state[action] = true;
      justPressedSet.add(action);
    }
  }

  function release(action, sourceId) {
    const sources = activeSources.get(action);
    if (!sources) return;
    sources.delete(sourceId);
    if (sources.size === 0) {
      state[action] = false;
    }
  }

  function onKeyDown(e) {
    const action = KEY_MAP[e.code];
    if (!action) return;
    e.preventDefault();
    press(action, `key:${e.code}`);
  }

  function onKeyUp(e) {
    const action = KEY_MAP[e.code];
    if (!action) return;
    e.preventDefault();
    release(action, `key:${e.code}`);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  // Losing window focus mid-press (alt-tab, etc.) must not leave a key
  // stuck "held" forever.
  window.addEventListener('blur', () => {
    for (const name of ACTIONS) {
      activeSources.get(name).clear();
      state[name] = false;
    }
  });

  for (const [id, action] of Object.entries(TOUCH_BUTTONS)) {
    const el = document.getElementById(id);
    if (!el) continue;
    const activePointerIds = new Set();

    const onPointerDown = (e) => {
      e.preventDefault();
      activePointerIds.add(e.pointerId);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Some browsers reject capture for non-primary pointers; harmless.
      }
      press(action, `touch:${e.pointerId}`);
    };

    const onPointerEnd = (e) => {
      if (!activePointerIds.has(e.pointerId)) return;
      activePointerIds.delete(e.pointerId);
      release(action, `touch:${e.pointerId}`);
    };

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointerup', onPointerEnd);
    el.addEventListener('pointercancel', onPointerEnd);
    el.addEventListener('pointerleave', onPointerEnd);
  }

  function justPressed(name) {
    return justPressedSet.has(name);
  }

  function consume(name) {
    justPressedSet.delete(name);
  }

  // Exposed so non-DOM-button touch targets (e.g. the HUD's canvas-drawn
  // pause icon in main.js) can drive an action exactly like a real key/touch
  // source does — a press+release pair immediately latches justPressed()
  // for the next scene.update(), same as a quick keyboard tap.
  return { state, justPressed, consume, press, release };
}
