import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bmr,
  leanMassKg,
  workoutKcal,
  stepsKcal,
  mealKcal,
  summarizeDay,
  summarizeRange,
  lastNDates,
  macroTargets,
  PROTEIN_QUICK_ADDS,
  DEFAULT_PROFILE,
} from '../src/calc.js';

const profile = { ...DEFAULT_PROFILE, age: 38, heightCm: 163, weightKg: 55 };

test('bmr uses Mifflin-St Jeor for a woman when nothing else is known', () => {
  // 10*55 + 6.25*163 - 5*38 - 161 = 1217.75
  assert.deepEqual(bmr(profile), { kcal: 1218, method: 'mifflin-st-jeor' });
});

test('bmr uses Mifflin-St Jeor male constant', () => {
  assert.equal(bmr({ ...profile, sex: 'male' }).kcal, 1384);
});

test('bmr uses Katch-McArdle when body fat is known', () => {
  // lean mass = 55 * 0.75 = 41.25; 370 + 21.6*41.25 = 1261
  assert.deepEqual(bmr({ ...profile, bodyFatPct: 25 }), { kcal: 1261, method: 'katch-mcardle' });
});

test('a measured InBody BMR wins over formulas', () => {
  assert.deepEqual(bmr({ ...profile, bodyFatPct: 25, measuredBmr: '1290' }), {
    kcal: 1290,
    method: 'measured',
  });
});

test('empty or invalid body fat is ignored', () => {
  assert.equal(leanMassKg({ ...profile, bodyFatPct: '' }), null);
  assert.equal(leanMassKg({ ...profile, bodyFatPct: 0 }), null);
  assert.equal(leanMassKg({ ...profile, bodyFatPct: 120 }), null);
});

test('workoutKcal subtracts resting MET', () => {
  // (6 - 1) * 55 * 1h = 275
  assert.equal(workoutKcal({ activity: 'strength_heavy', minutes: 60 }, 55), 275);
  assert.equal(workoutKcal({ activity: 'yoga', minutes: 30 }, 55), 41);
});

test('workoutKcal uses an explicit kcal from a watch when given', () => {
  assert.equal(workoutKcal({ activity: 'hiit', minutes: 30, kcal: 310 }, 55), 310);
});

test('workoutKcal is 0 for unknown activity or no minutes', () => {
  assert.equal(workoutKcal({ activity: 'nope', minutes: 30 }, 55), 0);
  assert.equal(workoutKcal({ activity: 'yoga', minutes: 0 }, 55), 0);
});

test('stepsKcal', () => {
  assert.equal(stepsKcal(10000, 55), 275);
  assert.equal(stepsKcal('', 55), 0);
});

test('mealKcal derives calories from macros when kcal is blank', () => {
  assert.equal(mealKcal({ protein: 30, carbs: 40, fat: 10 }), 370);
  assert.equal(mealKcal({ kcal: '450', protein: 30 }), 450);
  assert.equal(mealKcal({ kcal: '', protein: 25 }), 100);
});

test('summarizeDay computes burn, balance and target', () => {
  const day = {
    meals: [
      { name: 'Breakfast', protein: 30, carbs: 50, fat: 15 }, // 455
      { name: 'Lunch', kcal: 600, protein: 40, carbs: 60, fat: 20 },
      { name: 'Dinner', kcal: 700, protein: 45, carbs: 70, fat: 25 },
    ],
    workouts: [{ activity: 'strength_heavy', minutes: 60 }], // 275
    steps: 8000, // 220
  };
  const s = summarizeDay(day, profile);
  assert.equal(s.bmr, 1218);
  assert.equal(s.baseline, 1462); // 1218 * 1.2 = 1461.6
  assert.equal(s.exercise, 275);
  assert.equal(s.steps, 220);
  assert.equal(s.burn, 1957);
  assert.equal(s.intake, 1755);
  assert.equal(s.balance, -202);
  assert.equal(s.target, 2157);
  assert.equal(s.vsTarget, -402);
  assert.equal(s.protein, 115);
  assert.equal(s.proteinTarget, 88); // 55 * 1.6
  assert.equal(s.fatTarget, 44); // 55 * 0.8
  // (2157 - 88*4 - 44*9) / 4 = 352.25
  assert.equal(s.carbsTarget, 352);
  assert.equal(s.proteinGap, 0);
});

test('summarizeDay handles a missing day', () => {
  const s = summarizeDay(undefined, profile);
  assert.equal(s.intake, 0);
  assert.equal(s.burn, s.baseline);
});

test('summarizeRange skips days without meals', () => {
  const days = {
    '2026-12-14': { meals: [{ kcal: 2000 }], workouts: [], steps: 0 },
    '2026-12-15': { meals: [], workouts: [], steps: 0 },
    '2026-12-16': { meals: [{ kcal: 1700, protein: 100 }], workouts: [], steps: 0 },
  };
  const r = summarizeRange(days, ['2026-12-14', '2026-12-15', '2026-12-16'], profile);
  assert.equal(r.rows.length, 3);
  assert.equal(r.loggedDays, 2);
  // burn = 1462 each day: +538 and +238
  assert.equal(r.totalBalance, 776);
  assert.equal(r.avgBalance, 388);
  assert.equal(r.avgProtein, 50);
  assert.equal(r.estWeightChangeKg, 0.1);
});

test('summarizeRange with nothing logged', () => {
  const r = summarizeRange({}, ['2026-12-16'], profile);
  assert.equal(r.loggedDays, 0);
  assert.equal(r.avgBalance, 0);
});

test('lastNDates crosses month and year boundaries', () => {
  assert.deepEqual(lastNDates('2027-01-02', 4), [
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
  ]);
});

test('macroTargets gives the leftover calories to carbs', () => {
  assert.deepEqual(macroTargets({ weightKg: 50, proteinPerKg: 1.6, fatPerKg: 0.8 }, 2000), {
    protein: 80,
    fat: 40,
    carbs: 330,
  });
  assert.equal(macroTargets({ weightKg: 50, proteinPerKg: 2, fatPerKg: 1 }, 500).carbs, 0);
});

test('proteinGap shows how much protein is still missing', () => {
  const s = summarizeDay({ meals: [{ kcal: 1500, protein: 40, carbs: 250, fat: 40 }] }, profile);
  assert.equal(s.proteinGap, 48);
});

test('quick-add foods have calories that roughly match their macros', () => {
  for (const f of PROTEIN_QUICK_ADDS) {
    const fromMacros = f.protein * 4 + f.carbs * 4 + f.fat * 9;
    assert.ok(Math.abs(fromMacros - f.kcal) / f.kcal < 0.2, f.name);
  }
});

import { weekdayOf, pendingRecurring, ACTIVITIES as ACTS } from '../src/calc.js';

test('tennis matches the InBody figure (173 kcal per 30 min at 57.6 kg)', () => {
  // gross kcal = MET x kg x hours
  assert.equal(Math.round(ACTS.tennis.met * 57.6 * 0.5), 173);
  // the app counts the part above resting: (6 - 1) x 55 x 1 h
  assert.equal(workoutKcal({ activity: 'tennis', minutes: 60 }, 55), 350);
  assert.equal(workoutKcal({ activity: 'tennis', minutes: 90 }, 55), 525);
});

test('tennis is offered on Monday and Saturday until it is logged', () => {
  assert.equal(weekdayOf('2026-12-14'), 1); // Monday
  assert.equal(weekdayOf('2026-12-19'), 6); // Saturday
  const p = DEFAULT_PROFILE;
  assert.equal(pendingRecurring(p, undefined, '2026-12-14').length, 1);
  assert.equal(pendingRecurring(p, undefined, '2026-12-15').length, 0);
  const logged = { workouts: [{ activity: 'tennis', minutes: 60, recurring: true }] };
  assert.equal(pendingRecurring(p, logged, '2026-12-19').length, 0);
});

import { dayType as dayTypeFn, summarizeDay as summarize2, DEFAULT_PROFILE as DP } from '../src/calc.js';

test('dayType: logged workout wins, then choice, then schedule', () => {
  assert.deepEqual(dayTypeFn({ workouts: [{ activity: 'strength_session', minutes: 60 }], dayType: 'rest' }, false), { type: 'train', locked: true, chosen: false });
  assert.equal(dayTypeFn({ workouts: [], dayType: 'rest' }, true).type, 'rest');
  assert.equal(dayTypeFn({ workouts: [], dayType: 'train' }, false).type, 'train');
  assert.equal(dayTypeFn({ workouts: [] }, true).type, 'train');
  assert.equal(dayTypeFn(undefined, false).type, 'rest');
  assert.equal(dayTypeFn({ workouts: [] }, 'tennis').type, 'tennis');
  assert.equal(dayTypeFn({ workouts: [], dayType: 'tennis' }, false).type, 'tennis');
  assert.equal(dayTypeFn({ workouts: [{ activity: 'tennis', minutes: 60 }] }, false).type, 'tennis');
});

test('summarizeDay adds planned kcal only until a workout is logged', () => {
  const base = summarize2({ meals: [], workouts: [] }, DP);
  const planned = summarize2({ meals: [], workouts: [] }, DP, { plannedKcal: 230 });
  assert.equal(planned.target - base.target, 230);
  assert.equal(planned.burn, base.burn);
  const logged = summarize2({ meals: [], workouts: [{ activity: 'strength_session', minutes: 60 }] }, DP, { plannedKcal: 230 });
  assert.equal(logged.planned, 0);
});
