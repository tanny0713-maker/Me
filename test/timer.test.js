import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restPhases, intervalPhases, totalSeconds, phaseAt, formatClock } from '../src/timer.js';

test('intervalPhases alternates work and rest with no trailing rest', () => {
  const p = intervalPhases({ work: 20, rest: 40, rounds: 3 });
  assert.deepEqual(p.map((x) => x.type), ['work', 'rest', 'work', 'rest', 'work']);
  assert.equal(totalSeconds(p), 140);
});

test('intervalPhases with no rest', () => {
  assert.equal(intervalPhases({ work: 900, rest: 0, rounds: 1 }).length, 1);
});

test('phaseAt walks through phases and ends with null', () => {
  const p = intervalPhases({ work: 20, rest: 40, rounds: 2 });
  assert.deepEqual(phaseAt(p, 0), { index: 0, type: 'work', round: 1, rounds: 2, remaining: 20 });
  assert.equal(phaseAt(p, 19.5).remaining, 1);
  assert.equal(phaseAt(p, 20).type, 'rest');
  assert.equal(phaseAt(p, 60).round, 2);
  assert.equal(phaseAt(p, 80), null);
  assert.equal(phaseAt(restPhases(90), 30).remaining, 60);
});

test('formatClock', () => {
  assert.equal(formatClock(90), '1:30');
  assert.equal(formatClock(5), '0:05');
  assert.equal(formatClock(-3), '0:00');
});
