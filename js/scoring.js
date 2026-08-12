// Pure scoring logic: points, combo multiplier, double-score window, ranks.
// No `window`/`document`/`fetch` references — must import cleanly in Node.

const COMBO_WINDOW = 4; // seconds between catches before the combo resets
const DOUBLE_WINDOW = 10; // seconds a bill's double-score window stays open
const COMBO_MULTIPLIER_CAP = 4;
const CATCH_BASE = 100;
const BILL_POINTS = 500;
const FLOP_PENALTY = 250;

const RANK_TITLES = ['Ceiling Marshall', 'Deputy of Reflections', 'Sparkle Cadet'];

export function rankTitle(rankIndex) {
  return RANK_TITLES[rankIndex] ?? '';
}

export function createScore() {
  const state = {
    points: 0,
    combo: 0,
    comboWindowRemaining: 0,
    doubleWindowRemaining: 0,

    doubleActive() {
      return state.doubleWindowRemaining > 0;
    },

    addCatch() {
      if (state.comboWindowRemaining <= 0) state.combo = 0;
      state.combo += 1;
      const multiplier = Math.min(1 + 0.5 * (state.combo - 1), COMBO_MULTIPLIER_CAP);
      let amount = CATCH_BASE * multiplier;
      if (state.doubleActive()) amount *= 2;
      state.points += amount;
      state.comboWindowRemaining = COMBO_WINDOW;
    },

    addBill() {
      state.points += BILL_POINTS;
      state.doubleWindowRemaining = DOUBLE_WINDOW;
    },

    addFlop() {
      state.points = Math.max(0, state.points - FLOP_PENALTY);
      state.combo = 0;
      state.comboWindowRemaining = 0;
    },

    addBossBonus(levelIndex) {
      state.points += 1000 * (levelIndex + 1);
    },

    addTimeBonus(secondsRemaining) {
      state.points += 10 * Math.max(0, secondsRemaining);
    },

    tick(dt) {
      if (state.comboWindowRemaining > 0) {
        state.comboWindowRemaining = Math.max(0, state.comboWindowRemaining - dt);
        if (state.comboWindowRemaining <= 0) state.combo = 0;
      }
      if (state.doubleWindowRemaining > 0) {
        state.doubleWindowRemaining = Math.max(0, state.doubleWindowRemaining - dt);
      }
    },
  };

  return state;
}
