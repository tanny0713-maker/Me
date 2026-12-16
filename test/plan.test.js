import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAN, DAY_ORDER, nextPlanDay, lastSetsFor, suggestNext, sessionVolume, findExercise, weeklySetsByFocus } from '../src/plan.js';

test('every session is full body: legs/glutes, a push and a pull', () => {
  const push = ['db_bench', 'db_ohp', 'arnold_press'];
  const pull = ['cable_row', 'lat_pulldown', 'cs_row'];
  for (const key of DAY_ORDER) {
    const ids = PLAN.days[key].exercises.map((e) => e.id);
    assert.ok(PLAN.days[key].exercises.some((e) => e.focus === 'glutes'), `${key} has glutes`);
    assert.ok(ids.some((id) => push.includes(id)), `${key} has a push`);
    assert.ok(ids.some((id) => pull.includes(id)), `${key} has a pull`);
    assert.ok(PLAN.days[key].exercises.some((e) => e.focus === 'shoulders'), `${key} has shoulders`);
  }
});

test('glutes and shoulders get at least 12 direct working sets a week', () => {
  const v = weeklySetsByFocus();
  assert.ok(v.glutes >= 12);
  assert.ok(v.shoulders >= 12);
});

test('exercise ids are unique and rep ranges valid', () => {
  const ids = DAY_ORDER.flatMap((k) => PLAN.days[k].exercises.map((e) => e.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    const e = findExercise(id);
    assert.ok(e.repMin <= e.repMax && e.sets > 0, id);
  }
});

test('nextPlanDay rotates A -> B -> C -> A', () => {
  assert.equal(nextPlanDay({}), 'A');
  assert.equal(nextPlanDay({ '2026-12-14': { day: 'A' } }), 'B');
  assert.equal(nextPlanDay({ '2026-12-14': { day: 'A' }, '2026-12-16': { day: 'C' } }), 'A');
  assert.equal(nextPlanDay({ '2026-12-16': { day: 'B' }, '2026-12-01': { day: 'C' } }), 'C');
});

test('lastSetsFor finds the latest session before a date with reps logged', () => {
  const sessions = {
    '2026-12-01': { day: 'A', sets: { squat: [{ kg: 40, reps: 8 }] } },
    '2026-12-08': { day: 'A', sets: { squat: [{ kg: 42.5, reps: 0 }] } },
    '2026-12-15': { day: 'A', sets: { squat: [{ kg: 45, reps: 6 }] } },
  };
  assert.equal(lastSetsFor(sessions, 'squat', '2026-12-15').date, '2026-12-01');
  assert.equal(lastSetsFor(sessions, 'squat').date, '2026-12-15');
  assert.equal(lastSetsFor(sessions, 'rdl'), null);
});

const hipThrust = findExercise('hip_thrust'); // 4 x 8-12, +5 kg

test('suggestNext adds weight when every set reaches the top of the range', () => {
  const s = suggestNext(hipThrust, { sets: Array(4).fill({ kg: 60, reps: 12 }) });
  assert.deepEqual([s.kg, s.reps], [65, 8]);
});

test('suggestNext keeps weight and adds a rep otherwise', () => {
  const s = suggestNext(hipThrust, { sets: [{ kg: 60, reps: 12 }, { kg: 60, reps: 11 }, { kg: 60, reps: 10 }, { kg: 60, reps: 9 }] });
  assert.deepEqual([s.kg, s.reps], [60, 10]);
});

test('suggestNext needs all planned sets before adding weight', () => {
  const s = suggestNext(hipThrust, { sets: [{ kg: 60, reps: 12 }, { kg: 60, reps: 12 }] });
  assert.equal(s.kg, 60);
});

test('suggestNext for first time and timed holds', () => {
  assert.equal(suggestNext(hipThrust, null).kg, null);
  const plank = findExercise('plank');
  assert.match(suggestNext(plank, null).note, /hold/);
  const s = suggestNext(plank, { sets: [{ reps: 45 }, { reps: 50 }] });
  assert.match(s.note, /harder/);
});

test('sessionVolume', () => {
  assert.equal(sessionVolume({ sets: { a: [{ kg: 40, reps: 8 }, { kg: 40, reps: 7 }], b: [{ reps: 30 }] } }), 600);
  assert.equal(sessionVolume(undefined), 0);
});
