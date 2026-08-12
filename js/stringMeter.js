// Pure string meter logic: a 0..100 gauge that drains over time.
// No `window`/`document`/`fetch` references — must import cleanly in Node.

const MAX_VALUE = 100;
const MIN_VALUE = 0;
const DRAIN_PER_SECOND = 1.5;

function clamp(value) {
  return Math.min(MAX_VALUE, Math.max(MIN_VALUE, value));
}

export function createMeter() {
  const state = {
    value: MAX_VALUE,

    tick(dt) {
      state.value = clamp(state.value - DRAIN_PER_SECOND * dt);
    },

    damage(n) {
      state.value = clamp(state.value - n);
    },

    refill(n) {
      state.value = clamp(state.value + n);
    },

    isEmpty() {
      return state.value <= MIN_VALUE;
    },
  };

  return state;
}
