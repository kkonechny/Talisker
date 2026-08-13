// Pure scoring logic: points, combo multiplier, double-score window, ranks.
// No `window`/`document`/`fetch` references — must import cleanly in Node.

const COMBO_WINDOW = 4; // seconds between catches before the combo resets
const DOUBLE_WINDOW = 10; // seconds a bill's double-score window stays open
const COMBO_MULTIPLIER_CAP = 4;
const CATCH_BASE = 100;
const BILL_POINTS = 500;
const FLOP_PENALTY = 250;
const BOSS_BONUS_BASE = 1000;

const RANK_TITLES = ['Ceiling Marshall', 'Deputy of Reflections', 'Sparkle Cadet'];

export function rankTitle(rankIndex) {
  return RANK_TITLES[rankIndex] ?? '';
}

/**
 * Points multiplier for the Nth catch in a combo: 1x, 1.5x, 2x, ... capped at
 * COMBO_MULTIPLIER_CAP. The single source of truth — addCatch() scores with it
 * and the HUD labels the combo popup with it, so the two can never drift.
 * A combo of 0 or 1 (the first catch) is worth 1x.
 */
export function comboMultiplier(combo) {
  return Math.min(1 + 0.5 * (Math.max(1, combo) - 1), COMBO_MULTIPLIER_CAP);
}

/**
 * Points for containing the boss of `levelIndex`. The single source of truth:
 * addBossBonus() pays it and the boss scene's victory card displays it, so the
 * two can never drift.
 */
export function bossBonus(levelIndex) {
  return BOSS_BONUS_BASE * (levelIndex + 1);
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
      let amount = CATCH_BASE * comboMultiplier(state.combo);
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
      state.points += bossBonus(levelIndex);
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
