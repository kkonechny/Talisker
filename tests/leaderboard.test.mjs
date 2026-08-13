import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getLocalScores,
  saveLocalScore,
  getLastInitials,
  saveLastInitials,
} from '../js/leaderboard.js';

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
