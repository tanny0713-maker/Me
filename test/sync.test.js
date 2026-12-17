import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasData, reconcile, createSaver, connectCloud, applyInbox } from '../src/sync.js';
import { emptyState } from '../src/store.js';

test('hasData', () => {
  assert.equal(hasData(emptyState()), false);
  assert.equal(hasData({ ...emptyState(), scans: [{}] }), true);
  assert.equal(hasData(null), false);
});

test('reconcile prefers the cloud copy and uploads local-only data', () => {
  const local = { ...emptyState(), days: { '2026-12-16': {} } };
  const remote = { ...emptyState(), scans: [{ date: '2026-05-11' }] };
  assert.deepEqual(reconcile(local, remote), { state: remote, upload: false });
  assert.deepEqual(reconcile(local, null), { state: local, upload: true });
  assert.deepEqual(reconcile(emptyState(), null), { state: emptyState(), upload: false });
});

test('createSaver writes one at a time and skips to the newest state', async () => {
  const written = [];
  let release;
  const write = (s) => {
    written.push(s);
    return new Promise((r) => (release = r));
  };
  const saver = createSaver(write);
  const first = saver.save(1);
  saver.save(2);
  saver.save(3);
  assert.deepEqual(written, [1]);
  release();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(written, [1, 3]);
  release();
  await first;
});

test('createSaver reports errors and keeps going', async () => {
  const statuses = [];
  const saver = createSaver(async () => {
    throw new Error('nope');
  }, (s) => statuses.push(s));
  await saver.save(1);
  assert.deepEqual(statuses, ['saving', 'error']);
});

test('connectCloud is null outside an artifact', async () => {
  assert.equal(await connectCloud(), null);
});

test('connectCloud loads and saves through a db document', async () => {
  const store = {};
  globalThis.claude = {
    use: async (name) =>
      name === 'db'
        ? {
            doc: (path) => ({
              get: async () => ({ exists: path in store, data: () => store[path], metadata: {} }),
              set: async (v) => {
                store[path] = v;
              },
              collection: () => ({ onSnapshot: () => () => {}, doc: () => ({ delete: async () => {} }) }),
            }),
          }
        : { id: async () => 'u1' },
  };
  try {
    const cloud = await connectCloud();
    assert.equal(await cloud.load(), null);
    await cloud.save({ a: 1 });
    assert.ok('data/users/u1/me-log' in store);
    assert.deepEqual(await cloud.load(), { a: 1 });
  } finally {
    delete globalThis.claude;
  }
});

test('applyInbox adds meals to the right day once', () => {
  const start = { ...emptyState(), days: { '2026-12-16': { meals: [{ name: 'Toast', kcal: 200 }], workouts: [], steps: 0 } } };
  const entries = [
    { id: 'm1', date: '2026-12-16', name: 'Chicken rice', kcal: 650, protein: 35, carbs: 85, fat: 18 },
    { id: 'm2', date: '2026-12-17', name: 'Latte', protein: 8, carbs: 12, fat: 7 },
    { id: 'bad', date: 'today', name: 'x' },
  ];
  const r = applyInbox(start, entries);
  assert.deepEqual(r.done, ['m1', 'm2']);
  assert.equal(r.added.length, 2);
  assert.equal(r.state.days['2026-12-16'].meals.length, 2);
  assert.equal(r.state.days['2026-12-16'].meals[1].inboxId, 'm1');
  assert.equal(r.state.days['2026-12-17'].meals[0].kcal, null); // worked out from macros
  assert.equal(start.days['2026-12-16'].meals.length, 1); // not mutated

  const again = applyInbox(r.state, entries);
  assert.equal(again.added.length, 0);
  assert.deepEqual(again.done, ['m1', 'm2']);
  assert.equal(again.state, r.state);
});

test('applyInbox handles scans and profile updates', () => {
  const start = { ...emptyState(), scans: [{ date: '2026-05-11', weightKg: 50 }] };
  const r = applyInbox(start, [
    { id: 's1', type: 'scan', date: '2026-05-11', weightKg: 57.6, smmKg: 24.2, fatMassKg: 13.5, bodyFatPct: 23.5, bmr: 1322, note: 'x' },
    { id: 's2', type: 'scan', date: '2026-05-12' }, // no weight: ignored
    { id: 'p1', type: 'profile', heightCm: 161, measuredBmr: 1322, hacked: true },
    { id: 'p2', type: 'profile' }, // nothing to change: ignored
  ]);
  assert.deepEqual(r.done, ['s1', 'p1']);
  assert.deepEqual(r.state.scans, [
    { date: '2026-05-11', weightKg: 57.6, smmKg: 24.2, fatMassKg: 13.5, bodyFatPct: 23.5, bmr: 1322 },
  ]);
  assert.equal(r.state.profile.heightCm, 161);
  assert.equal(r.state.profile.measuredBmr, 1322);
  assert.equal(r.state.profile.hacked, undefined);
  assert.equal(r.state.profile.age, 38);
});

test('applyInbox logs a free workout with working sets, time, calories and a note', () => {
  const start = { ...emptyState(), profile: { ...emptyState().profile, weightKg: 57.6 } };
  const r = applyInbox(start, [
    {
      id: 'w1', type: 'session', date: '2026-12-16', title: 'Glute day', note: 'Strong after breakfast', warmups: 2,
      exercises: [
        { id: 'smith_squat', name: 'Smith squat', sets: [{ kg: 30, reps: 6 }, { kg: 30, reps: 6 }] },
        { name: 'Bent-over fly', sets: [{ kg: 4, reps: 8 }] },
        { name: 'Empty', sets: [] },
      ],
    },
    { id: 'n1', type: 'note', date: '2026-12-16', text: 'Felt strong' },
  ]);
  assert.deepEqual(r.done, ['w1', 'n1']);
  const sess = r.state.sessions['2026-12-16'];
  assert.equal(sess.day, 'free');
  assert.deepEqual(Object.keys(sess.sets), ['smith_squat', 'custom_bent_over_fly']);
  assert.equal(sess.names.custom_bent_over_fly, 'Bent-over fly');
  const w = r.state.days['2026-12-16'].workouts;
  assert.equal(w.length, 1);
  assert.equal(w[0].activity, 'strength_session');
  assert.ok(w[0].minutes > 10 && w[0].kcal > 0);
  assert.equal(r.state.days['2026-12-16'].note, 'Felt strong');
  // applying the same note again doesn't duplicate it
  assert.equal(applyInbox(r.state, [{ id: 'n2', type: 'note', date: '2026-12-16', text: 'Felt strong' }]).state.days['2026-12-16'].note, 'Felt strong');
});

test('a session with real minutes replaces the estimate and a hand-typed duplicate', () => {
  const start = {
    ...emptyState(),
    profile: { ...emptyState().profile, weightKg: 57.6 },
    days: { '2026-12-16': { meals: [], steps: 0, workouts: [
      { activity: 'strength_heavy', minutes: 60, kcal: null },
      { activity: 'tennis', minutes: 60, kcal: null, recurring: true },
      { activity: 'strength_session', minutes: 38, kcal: 146, fromPlan: true },
    ] } },
  };
  const r = applyInbox(start, [{
    id: 'w2', type: 'workout', date: '2026-12-16', title: 'Glute day', minutes: 60, replaceManual: true,
    exercises: [{ id: 'hip_thrust', name: 'Hip thrust', sets: [{ kg: 40, reps: 8 }] }],
  }]);
  const w = r.state.days['2026-12-16'].workouts;
  assert.deepEqual(w.map((x) => x.activity), ['tennis', 'strength_session']);
  assert.equal(w[1].minutes, 60);
  assert.equal(w[1].kcal, 230); // (5 - 1) x 57.6 kg x 1 h
  assert.equal(r.state.sessions['2026-12-16'].minutes, 60);
});

test('applyInbox meal_update fills in an existing meal without adding one', () => {
  const state = {
    profile: {},
    days: {
      '2026-12-17': {
        meals: [
          { name: 'Latte', kcal: 120, protein: 6, carbs: 10, fat: 7 },
          { name: 'Brown sugar latte', kcal: null, protein: 0, carbs: 0, fat: 0 },
          { name: 'Latte', kcal: null, protein: 0, carbs: 0, fat: 0 },
        ],
        workouts: [],
        steps: 0,
      },
    },
  };
  const r = applyInbox(state, [
    { id: 'u1', type: 'meal_update', date: '2026-12-17', name: ' latte ', kcal: 125, protein: 6, carbs: 10, fat: 7 },
    { id: 'u2', type: 'meal_update', date: '2026-12-17', name: 'Brown Sugar Latte', kcal: 185, protein: 6, carbs: 25, fat: 7 },
    { id: 'u3', type: 'meal_update', date: '2026-12-17', name: 'Pizza', kcal: 500 },
  ]);
  const meals = r.state.days['2026-12-17'].meals;
  assert.equal(meals.length, 3);
  assert.equal(meals[0].kcal, 120); // the filled-in latte is left alone
  assert.equal(meals[2].kcal, 125); // the blank one gets the numbers
  assert.deepEqual(meals[1], { name: 'Brown sugar latte', kcal: 185, protein: 6, carbs: 25, fat: 7 });
  assert.deepEqual(r.done, ['u1', 'u2']);
});
