import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGoal, goalProgress } from '../src/goal.js';

test('readGoal ignores blank and invalid values', () => {
  assert.deepEqual(readGoal({ goal: { weightKg: '58', bodyFatPct: '', smmKg: -1 } }), { weightKg: 58, bodyFatPct: null, smmKg: null });
  assert.deepEqual(readGoal({}), { weightKg: null, bodyFatPct: null, smmKg: null });
});

test('goalProgress measures the way from the first scan to the goal', () => {
  const scans = [
    { date: '2026-01-01', weightKg: 56, smmKg: 23, bodyFatPct: 25 },
    { date: '2026-03-01', weightKg: 57, smmKg: 24, bodyFatPct: 24 },
  ];
  const rows = Object.fromEntries(goalProgress(scans, { weightKg: 58, bodyFatPct: 21, smmKg: 25 }).map((r) => [r.key, r]));
  assert.equal(rows.smmKg.dir, 'up');
  assert.equal(rows.smmKg.left, 1);
  assert.equal(rows.smmKg.pct, 0.5);
  assert.equal(rows.bodyFatPct.dir, 'down');
  assert.equal(rows.bodyFatPct.left, 3);
  assert.equal(rows.bodyFatPct.pct, 0.25);
  assert.equal(rows.weightKg.pct, 0.5);
});

test('goalProgress handles a reached goal and missing data', () => {
  const rows = goalProgress([{ weightKg: 57, bodyFatPct: 20 }], { weightKg: null, bodyFatPct: 21, smmKg: 25 });
  const bf = rows.find((r) => r.key === 'bodyFatPct');
  assert.equal(bf.left, 0);
  assert.equal(bf.pct, 1);
  assert.equal(rows.find((r) => r.key === 'weightKg').pct, null);
  assert.equal(rows.find((r) => r.key === 'smmKg').now, null);
});
