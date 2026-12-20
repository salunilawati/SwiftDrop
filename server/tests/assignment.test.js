import test from 'node:test';
import assert from 'node:assert/strict';
import { greedyAssignment, hungarianAssignment } from '../algorithms.js';

test('Hungarian assignment finds the minimum cost one-to-one match', () => {
  const costs = [
    [1, 2],
    [2, 100],
  ];
  const optimized = hungarianAssignment(costs);
  const greedy = greedyAssignment(costs);

  assert.deepEqual(optimized.assignments, [1, 0]);
  assert.equal(optimized.totalCost, 4);
  assert.equal(greedy.totalCost, 101);
});

test('Hungarian assignment supports more riders than orders', () => {
  const result = hungarianAssignment([[8, 2, 5]]);
  assert.deepEqual(result.assignments, [1]);
  assert.equal(result.totalCost, 2);
});

test('Hungarian assignment rejects invalid matrix shapes', () => {
  assert.throws(() => hungarianAssignment([[1], [2]]), RangeError);
  assert.throws(() => hungarianAssignment([[1], [2, 3]]), RangeError);
});

test('Greedy assignment skips unavailable rider/order pairs', () => {
  const result = greedyAssignment([
    [Infinity, 3],
    [1, Infinity],
  ]);
  assert.deepEqual(result.assignments, [1, 0]);
  assert.equal(result.totalCost, 4);
});
