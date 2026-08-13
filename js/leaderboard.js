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

// ---------------------------------------------------------------------------
// Shared (Supabase) top-10 leaderboard. Pure REST wrappers — `fetchFn` is
// always injected by the caller (browser glue passes `window.fetch.bind
// (window)`; tests pass a mock). This file never references global `fetch`,
// `window`, or `document`, so it keeps importing cleanly in plain Node.
//
// `cfg` is `{ url, key }`, mapped by the caller from js/config.js's
// SUPABASE_URL/SUPABASE_ANON_KEY. An empty/missing url or key means the
// project hasn't been provisioned yet — both functions resolve immediately
// (null / false) without ever invoking fetchFn, so the game runs fully
// offline until Task 10 Step 4 fills in real config.
// ---------------------------------------------------------------------------

const FETCH_TIMEOUT_MS = 3000;
const MAX_SCORE = 1_000_000;

/** Whether `cfg` ({url, key}) has enough to attempt a shared-leaderboard call. */
export function hasConfig(cfg) {
  return Boolean(cfg && cfg.url && cfg.key);
}

function authHeaders(cfg) {
  return { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` };
}

/** uppercase, strip everything but A-Z, then require exactly 3 letters. */
function sanitizeName(name) {
  const cleaned = String(name ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  return cleaned.length === 3 ? cleaned : null;
}

function clampScore(score) {
  const n = Math.round(Number(score));
  const safe = Number.isFinite(n) ? n : 0;
  return Math.min(MAX_SCORE, Math.max(0, safe));
}

/**
 * Fetches the shared top-10 (`{name, score}[]`, sorted desc by the server).
 * Resolves `null` on ANY failure — non-2xx, network rejection, malformed/
 * non-array JSON, or the 3s timeout — so the caller always has a clean
 * "shared board unavailable, fall back to local" signal without needing to
 * inspect the error.
 */
export async function fetchTop10(fetchFn, cfg) {
  if (!hasConfig(cfg)) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url = `${cfg.url}/rest/v1/scores?select=name,score&order=score.desc&limit=10`;
    const res = await fetchFn(url, { headers: authHeaders(cfg), signal: controller.signal });
    if (!res || !res.ok) return null;
    const body = await res.json();
    if (!Array.isArray(body)) return null;
    return body;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Submits one `{name, score}` entry to the shared leaderboard. `name` is
 * sanitized (uppercased, non-letters stripped) and must be exactly 3 letters
 * after cleaning, else this rejects *without ever calling fetchFn*. `score`
 * is coerced to an integer and clamped to 0..1_000_000. Resolves `false` on
 * any failure (bad name, empty config, non-2xx, network error, timeout) —
 * the caller always saves the score locally regardless of this result.
 */
export async function submitScore(fetchFn, cfg, { name, score } = {}) {
  const cleanName = sanitizeName(name);
  if (!cleanName) return false;
  if (!hasConfig(cfg)) return false;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url = `${cfg.url}/rest/v1/scores`;
    const res = await fetchFn(url, {
      method: 'POST',
      headers: {
        ...authHeaders(cfg),
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ name: cleanName, score: clampScore(score) }),
      signal: controller.signal,
    });
    return Boolean(res && res.ok);
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}
