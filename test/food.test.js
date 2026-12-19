import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foodPrompt, readEstimate } from '../src/food.js';

test('foodPrompt includes the food and asks for JSON', () => {
  const p = foodPrompt('2 eggs on toast');
  assert.match(p, /Food: 2 eggs on toast/);
  assert.match(p, /JSON only/);
});

test('readEstimate keeps a consistent answer', () => {
  assert.deepEqual(readEstimate({ name: 'Eggs on toast', kcal: 330, protein: 17, carbs: 28, fat: 16, note: '2 eggs, 2 slices' }), {
    name: 'Eggs on toast', kcal: 330, protein: 17, carbs: 28, fat: 16, note: '2 eggs, 2 slices',
  });
});

test('readEstimate fixes kcal that does not match the macros', () => {
  assert.equal(readEstimate({ kcal: 900, protein: 20, carbs: 30, fat: 10 }).kcal, 290);
  assert.equal(readEstimate({ protein: 20, carbs: 30, fat: 10 }).kcal, 290);
});

test('readEstimate rejects non-food and bad numbers', () => {
  assert.equal(readEstimate({ error: 'not food' }), null);
  assert.equal(readEstimate({ protein: 'lots', carbs: 1, fat: 1 }), null);
  assert.equal(readEstimate(null), null);
});
