import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getLocalScores,
  saveLocalScore,
  getLastInitials,
  saveLastInitials,
  fetchTop10,
  submitScore,
} from '../js/leaderboard.js';

const CFG = { url: 'https://abcxyz.supabase.co', key: 'anon-key-123' };

test('getLocalScores returns [] when the key is missing', () => {
  assert.deepEqual(getLocalScores({}), []);
});

test('getLocalScores returns [] for corrupt JSON and does not throw', () => {
  const storage = { talisker_scores: '{not json' };
  assert.deepEqual(getLocalScores(storage), []);
});

test('getLocalScores returns [] when the parsed JSON is not an array', () => {
  const storage = { talisker_scores: JSON.stringify({ oops: true }) };
  assert.deepEqual(getLocalScores(storage), []);
});

test('saveLocalScore inserts and keeps the list sorted descending by score', () => {
  const storage = {};
  saveLocalScore(storage, { name: 'AAA', score: 100 });
  saveLocalScore(storage, { name: 'BBB', score: 300 });
  saveLocalScore(storage, { name: 'CCC', score: 200 });
  const list = getLocalScores(storage);
  assert.deepEqual(
    list.map((e) => e.name),
    ['BBB', 'CCC', 'AAA'],
  );
  assert.deepEqual(
    list.map((e) => e.score),
    [300, 200, 100],
  );
});

test('saveLocalScore trims the list to the top 10', () => {
  const storage = {};
  for (let i = 0; i < 12; i++) {
    saveLocalScore(storage, { name: 'AAA', score: i * 10 });
  }
  const list = getLocalScores(storage);
  assert.equal(list.length, 10);
  // Highest scores kept: 110, 100, ..., 20 (the two lowest, 0 and 10, dropped).
  assert.deepEqual(
    list.map((e) => e.score),
    [110, 100, 90, 80, 70, 60, 50, 40, 30, 20],
  );
});

test('saveLocalScore returns the trimmed, sorted list', () => {
  const storage = {};
  const result = saveLocalScore(storage, { name: 'ABC', score: 42 });
  assert.deepEqual(result, [{ name: 'ABC', score: 42 }]);
});

test('saveLocalScore recovers from corrupt existing JSON instead of throwing', () => {
  const storage = { talisker_scores: 'not valid json at all' };
  saveLocalScore(storage, { name: 'XYZ', score: 500 });
  const list = getLocalScores(storage);
  assert.deepEqual(list, [{ name: 'XYZ', score: 500 }]);
});

test('saveLocalScore recovers from an empty-string value', () => {
  const storage = { talisker_scores: '' };
  saveLocalScore(storage, { name: 'XYZ', score: 500 });
  assert.deepEqual(getLocalScores(storage), [{ name: 'XYZ', score: 500 }]);
});

test('getLastInitials defaults to AAA when nothing is stored', () => {
  assert.equal(getLastInitials({}), 'AAA');
});

test('getLastInitials defaults to AAA for a malformed stored value', () => {
  assert.equal(getLastInitials({ talisker_initials: 'nope!' }), 'AAA');
  assert.equal(getLastInitials({ talisker_initials: 'AB' }), 'AAA');
  assert.equal(getLastInitials({ talisker_initials: 12345 }), 'AAA');
});

test('saveLastInitials round-trips through getLastInitials', () => {
  const storage = {};
  saveLastInitials(storage, 'KTK');
  assert.equal(getLastInitials(storage), 'KTK');
});

test('local score helpers never touch window/document/fetch (importable in Node)', () => {
  // Implicit: this whole file importing js/leaderboard.js in plain Node without
  // a DOM already proves it. This test just documents the intent.
  assert.equal(typeof getLocalScores, 'function');
  assert.equal(typeof saveLocalScore, 'function');
});

// ---------------------------------------------------------------------------
// fetchTop10 / submitScore — shared Supabase leaderboard. `fetchFn` is always
// injected by the caller; these functions never touch global fetch/window.
// ---------------------------------------------------------------------------

function okResponse(body) {
  return { ok: true, status: 200, json: async () => body };
}

function badResponse(status) {
  return { ok: false, status, json: async () => ({}) };
}

test('fetchTop10 calls fetchFn with the exact URL, method, and headers', async () => {
  let seenUrl;
  let seenOpts;
  const fetchFn = async (url, opts) => {
    seenUrl = url;
    seenOpts = opts;
    return okResponse([{ name: 'AAA', score: 10 }]);
  };
  const result = await fetchTop10(fetchFn, CFG);
  assert.equal(
    seenUrl,
    'https://abcxyz.supabase.co/rest/v1/scores?select=name,score&order=score.desc&limit=10',
  );
  assert.equal(seenOpts.headers.apikey, CFG.key);
  assert.equal(seenOpts.headers.Authorization, `Bearer ${CFG.key}`);
  assert.ok(seenOpts.signal instanceof AbortSignal);
  assert.deepEqual(result, [{ name: 'AAA', score: 10 }]);
});

test('fetchTop10 returns null on a non-2xx response', async () => {
  const fetchFn = async () => badResponse(500);
  const result = await fetchTop10(fetchFn, CFG);
  assert.equal(result, null);
});

test('fetchTop10 returns null when fetchFn rejects (network error)', async () => {
  const fetchFn = async () => {
    throw new Error('network down');
  };
  const result = await fetchTop10(fetchFn, CFG);
  assert.equal(result, null);
});

test('fetchTop10 returns null on malformed JSON', async () => {
  const fetchFn = async () => ({
    ok: true,
    status: 200,
    json: async () => {
      throw new Error('bad json');
    },
  });
  const result = await fetchTop10(fetchFn, CFG);
  assert.equal(result, null);
});

test('fetchTop10 returns null on a body that is not an array', async () => {
  const fetchFn = async () => okResponse({ oops: true });
  const result = await fetchTop10(fetchFn, CFG);
  assert.equal(result, null);
});

test('fetchTop10 returns null immediately without calling fetchFn when config is empty', async () => {
  let called = false;
  const fetchFn = async () => {
    called = true;
    return okResponse([]);
  };
  const result = await fetchTop10(fetchFn, { url: '', key: '' });
  assert.equal(result, null);
  assert.equal(called, false);
});

test('fetchTop10 returns null immediately without calling fetchFn when config is missing', async () => {
  let called = false;
  const fetchFn = async () => {
    called = true;
    return okResponse([]);
  };
  assert.equal(await fetchTop10(fetchFn, undefined), null);
  assert.equal(await fetchTop10(fetchFn, null), null);
  assert.equal(await fetchTop10(fetchFn, {}), null);
  assert.equal(called, false);
});

test('fetchTop10 aborts and returns null after a 3s timeout (fake timers)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fetchFn = (url, opts) =>
    new Promise((resolve, reject) => {
      opts.signal.addEventListener('abort', () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });
  const promise = fetchTop10(fetchFn, CFG);
  t.mock.timers.tick(3000);
  const result = await promise;
  assert.equal(result, null);
});

test('submitScore POSTs the exact URL, headers, and body', async () => {
  let seenUrl;
  let seenOpts;
  const fetchFn = async (url, opts) => {
    seenUrl = url;
    seenOpts = opts;
    return okResponse({});
  };
  const result = await submitScore(fetchFn, CFG, { name: 'abc', score: 42 });
  assert.equal(seenUrl, 'https://abcxyz.supabase.co/rest/v1/scores');
  assert.equal(seenOpts.method, 'POST');
  assert.equal(seenOpts.headers.apikey, CFG.key);
  assert.equal(seenOpts.headers.Authorization, `Bearer ${CFG.key}`);
  assert.equal(seenOpts.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seenOpts.body), { name: 'ABC', score: 42 });
  assert.equal(result, true);
});

test('submitScore returns false on a non-2xx response', async () => {
  const fetchFn = async () => badResponse(400);
  const result = await submitScore(fetchFn, CFG, { name: 'abc', score: 1 });
  assert.equal(result, false);
});

test('submitScore returns false when fetchFn rejects (network error)', async () => {
  const fetchFn = async () => {
    throw new Error('network down');
  };
  const result = await submitScore(fetchFn, CFG, { name: 'abc', score: 1 });
  assert.equal(result, false);
});

test('submitScore aborts and returns false after a 3s timeout (fake timers)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fetchFn = (url, opts) =>
    new Promise((resolve, reject) => {
      opts.signal.addEventListener('abort', () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });
  const promise = submitScore(fetchFn, CFG, { name: 'abc', score: 1 });
  t.mock.timers.tick(3000);
  const result = await promise;
  assert.equal(result, false);
});

test('submitScore sanitizes name: uppercases valid 3-letter names', async () => {
  let seenBody;
  const fetchFn = async (url, opts) => {
    seenBody = JSON.parse(opts.body);
    return okResponse({});
  };
  await submitScore(fetchFn, CFG, { name: 'ktk', score: 5 });
  assert.equal(seenBody.name, 'KTK');
});

test('submitScore strips non-letters before checking length', async () => {
  const fetchFn = async () => okResponse({});
  // 'a1b' -> strip digit -> 'AB' (2 letters) -> reject.
  assert.equal(await submitScore(fetchFn, CFG, { name: 'a1b', score: 5 }), false);
});

test('submitScore rejects names that are not exactly 3 letters after cleaning, without calling fetchFn', async () => {
  let called = false;
  const fetchFn = async () => {
    called = true;
    return okResponse({});
  };
  assert.equal(await submitScore(fetchFn, CFG, { name: 'ab!', score: 5 }), false); // cleans to 'AB'
  assert.equal(await submitScore(fetchFn, CFG, { name: 'abcde', score: 5 }), false); // cleans to 'ABCDE'
  assert.equal(await submitScore(fetchFn, CFG, { name: '', score: 5 }), false);
  assert.equal(await submitScore(fetchFn, CFG, { name: '123', score: 5 }), false); // cleans to ''
  assert.equal(called, false);
});

test('submitScore clamps score to 0..1_000_000 and coerces to an integer', async () => {
  let seenBody;
  const fetchFn = async (url, opts) => {
    seenBody = JSON.parse(opts.body);
    return okResponse({});
  };
  await submitScore(fetchFn, CFG, { name: 'abc', score: -5 });
  assert.equal(seenBody.score, 0);
  await submitScore(fetchFn, CFG, { name: 'abc', score: 5_000_000 });
  assert.equal(seenBody.score, 1_000_000);
  await submitScore(fetchFn, CFG, { name: 'abc', score: 42.7 });
  assert.equal(seenBody.score, 43);
});

test('submitScore returns false immediately without calling fetchFn when config is empty', async () => {
  let called = false;
  const fetchFn = async () => {
    called = true;
    return okResponse({});
  };
  const result = await submitScore(fetchFn, { url: '', key: '' }, { name: 'abc', score: 1 });
  assert.equal(result, false);
  assert.equal(called, false);
});

test('submitScore returns false immediately without calling fetchFn when config is missing', async () => {
  let called = false;
  const fetchFn = async () => {
    called = true;
    return okResponse({});
  };
  assert.equal(await submitScore(fetchFn, undefined, { name: 'abc', score: 1 }), false);
  assert.equal(await submitScore(fetchFn, {}, { name: 'abc', score: 1 }), false);
  assert.equal(called, false);
});

test('fetchTop10/submitScore never touch window/document at import time (importable in Node)', () => {
  assert.equal(typeof fetchTop10, 'function');
  assert.equal(typeof submitScore, 'function');
});
