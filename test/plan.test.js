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
  // extra routines reuse these exercises on purpose (shared history)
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

import {
  exerciseOptions,
  chooseOption,
  estimateSessionMinutes,
  strengthKcal,
  finisherKcal,
  finisherMinutes,
  findFinisher,
} from '../src/plan.js';

test('every exercise has at least two swap options with full prescriptions', () => {
  for (const key of DAY_ORDER) {
    for (const ex of PLAN.days[key].exercises) {
      const opts = exerciseOptions(ex);
      assert.ok(opts.length >= 3, `${ex.id} has options`);
      for (const o of opts) {
        assert.ok(o.sets > 0 && o.repMin > 0 && o.repMax >= o.repMin && o.rest > 0, o.id);
        assert.equal(o.focus, ex.focus, `${o.id} keeps the focus`);
        assert.equal(o.alts, undefined);
      }
    }
  }
});

test('an option inherits sets and rest but not the barbell increment', () => {
  const squat = PLAN.days.A.exercises[0];
  const goblet = chooseOption(squat, 'goblet_squat');
  assert.equal(goblet.sets, 3);
  assert.equal(goblet.rest, 90);
  assert.equal(goblet.increment, 1);
  const bridge = chooseOption(PLAN.days.A.exercises[1], 'band_glute_bridge');
  assert.equal(bridge.increment, undefined);
  assert.equal(chooseOption(squat, 'nope').id, 'squat');
  assert.equal(findExercise('goblet_squat').name, 'Goblet squat (dumbbell)');
});

test('session time and calories are estimated from sets, reps and rest', () => {
  const ex = [{ id: 'x', sets: 3, repMin: 8, repMax: 10, rest: 90 }];
  // warm-up 480 + 3 x 30 s work + 2 x 90 rest + 30 change = 780 s = 13 min
  assert.equal(estimateSessionMinutes(ex), 13);
  // only 2 sets logged: 480 + 2 x 24 + 90 + 30 = 648 s
  assert.equal(estimateSessionMinutes(ex, { x: [{ reps: 8 }, { reps: 8 }] }), 11);
  assert.equal(estimateSessionMinutes(ex, {}), 8);
  // (5 - 1) x 55 kg x 1 h
  assert.equal(strengthKcal(60, 55), 220);
  const minutes = estimateSessionMinutes(PLAN.days.A.exercises);
  assert.ok(minutes >= 45 && minutes <= 75, `${minutes}`);
});

test('interval finishers have time and calories', () => {
  const bike = findFinisher('bike_sprints');
  assert.equal(finisherMinutes(bike), 7); // 8 x 60 - 40 = 440 s
  // work 160 s at MET 10, rest 280 s at MET 3
  assert.equal(finisherKcal(bike, 55), 22 + 9);
  assert.equal(finisherMinutes(findFinisher('zone2')), 15);
  for (const f of PLAN.finishers) assert.ok(finisherKcal(f, 55) > 0, f.id);
});

import { scheduledSession } from '../src/plan.js';

test('the week fits around tennis with no shoulder-heavy session the day before', () => {
  assert.equal(PLAN.week[1].tennis, true);
  assert.equal(PLAN.week[6].tennis, true);
  const sessions = [0, 1, 2, 3, 4, 5, 6].map((d) => scheduledSession(d)).filter(Boolean);
  assert.deepEqual(sessions.sort(), ['A', 'B', 'C']);
  const shoulderSets = (k) =>
    PLAN.days[k].exercises.filter((e) => e.focus === 'shoulders').reduce((s, e) => s + e.sets, 0);
  for (const tennisDay of [1, 6]) {
    const before = scheduledSession((tennisDay + 6) % 7);
    if (before) assert.ok(shoulderSets(before) <= 3, `day before tennis has light shoulders (${before})`);
  }
  // no strength session on a tennis day
  assert.equal(scheduledSession(1), null);
  assert.equal(scheduledSession(6), null);
});

import { ROUTINES } from '../src/plan.js';

test('there are several routines to pick, all full body with glutes and shoulders and swap options', () => {
  assert.ok(ROUTINES.length >= 5);
  for (const k of ROUTINES) {
    const d = PLAN.days[k];
    assert.ok(d.title && d.short, k);
    const ids = d.exercises.map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length, `${k} has no repeats`);
    assert.ok(d.exercises.some((e) => e.focus === 'glutes'), `${k} glutes`);
    assert.ok(d.exercises.some((e) => e.focus === 'shoulders'), `${k} shoulders`);
    for (const ex of d.exercises) {
      const opts = exerciseOptions(ex);
      assert.ok(opts.length >= 3, `${k}/${ex.id} options`);
      for (const o of opts) assert.ok(o.sets > 0 && o.rest > 0 && o.repMax >= o.repMin, `${k}/${o.id}`);
    }
    const min = estimateSessionMinutes(d.exercises);
    assert.ok(min >= 35 && min <= 80, `${k} ${min} min`);
  }
  // the glute routine matches what she trains and keeps the overrides
  assert.equal(chooseOption(PLAN.days.G.exercises[0], undefined).id, 'smith_squat');
  assert.equal(PLAN.days.G.exercises[1].sets, 2);
});
