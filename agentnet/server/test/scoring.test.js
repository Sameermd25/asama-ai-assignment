import test from 'node:test';
import assert from 'node:assert/strict';
import { cosine, isExcluded, feedbackBoost, select } from '../src/scoring.js';

test('cosine', () => {
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([0, 0], [1, 1]), 0);
});
test('excludes match whole words only', () => {
  assert.ok(isExcluded('Big crypto sale', ['crypto']));
  assert.ok(!isExcluded('cryptography news', ['crypto']));
});
test('feedback is neutral without history and bounded', () => {
  assert.equal(feedbackBoost(0, 0), 0);
  assert.ok(feedbackBoost(1000, 0) <= 0.1);
  assert.ok(feedbackBoost(0, 1000) >= -0.1);
});
test('select applies threshold, cap and exploration', () => {
  const scored = [{ score: 0.9 }, { score: 0.8 }, { score: 0.5 }, { score: 0.1 }];
  const r = select(scored, { threshold: 0.6, maxNotify: 1, exploreRate: 1, random: () => 0 });
  assert.equal(r.chosen.length, 1);
  assert.equal(r.explored.score, 0.5);
});
