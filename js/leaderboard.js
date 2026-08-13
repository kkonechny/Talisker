// Local (device-only) top-10 leaderboard. Pure functions with an injected
// `storage` — real usage passes `window.localStorage`, tests pass a plain
// object. Both support bracket-notation property access (Storage does too,
// via its named-property interface), so a single implementation works for
// both without needing getItem/setItem shims.
//
// No `window`/`document`/`fetch` references — must import cleanly in Node.
//
// Task 10 adds a shared Supabase leaderboard alongside this; this module
// only ever owns the on-device copy.

const SCORES_KEY = 'talisker_scores';
const INITIALS_KEY = 'talisker_initials';
const MAX_SCORES = 10;

/**
 * Reads the local top-10, sorted descending by score. Missing, empty,
 * corrupt, or unexpectedly-shaped JSON all resolve to `[]` rather than
 * throwing — a wiped/broken localStorage should never crash the title
 * screen, just show an empty board.
 */
export function getLocalScores(storage) {
  if (!storage) return [];
  let raw;
  try {
    raw = storage[SCORES_KEY];
  } catch {
    return [];
  }
  if (!raw) return [];

  let list;
  try {
    list = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];

  return list
    .filter((e) => e && typeof e.name === 'string' && typeof e.score === 'number')
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SCORES);
}

/**
 * Inserts `{ name, score }`, re-sorts descending, and trims to the top 10.
 * Reading through `getLocalScores` first means a corrupt existing value
 * resets safely instead of failing the insert. Returns the saved list.
 */
export function saveLocalScore(storage, { name, score }) {
  const list = getLocalScores(storage);
  list.push({ name, score });
  list.sort((a, b) => b.score - a.score);
  const trimmed = list.slice(0, MAX_SCORES);
  try {
    storage[SCORES_KEY] = JSON.stringify(trimmed);
  } catch {
    // Storage unavailable (private browsing quota, etc.) — the caller still
    // gets the correct in-memory result back even if it couldn't persist.
  }
  return trimmed;
}

/** Last-used 3-letter initials, so the picker doesn't default to AAA every run. */
export function getLastInitials(storage) {
  try {
    const raw = storage?.[INITIALS_KEY];
    if (typeof raw === 'string' && /^[A-Z]{3}$/.test(raw)) return raw;
  } catch {
    // fall through to default
  }
  return 'AAA';
}

export function saveLastInitials(storage, name) {
  try {
    storage[INITIALS_KEY] = name;
  } catch {
    // Nothing more we can do if storage is unavailable.
  }
}
