import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  loadState,
  saveState,
  normalizeState,
  updateDay,
  getDay,
  emptyState,
} from '../src/store.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    data,
  };
}

test('loadState returns defaults when storage is empty', () => {
  const s = loadState(memoryStorage());
  assert.deepEqual(s, emptyState());
});

test('loadState falls back to defaults on corrupt JSON', () => {
  const s = loadState(memoryStorage({ [STORAGE_KEY]: '{oops' }));
  assert.deepEqual(s, emptyState());
});

test('save then load round-trips', () => {
  const storage = memoryStorage();
  let state = emptyState();
  state = updateDay(state, '2026-12-16', (d) => {
    d.meals.push({ name: 'Eggs', kcal: 300 });
    d.steps = 9000;
    return d;
  });
  state.profile.weightKg = 56;
  saveState(storage, state);
  const loaded = loadState(storage);
  assert.equal(loaded.profile.weightKg, 56);
  assert.equal(getDay(loaded, '2026-12-16').meals[0].name, 'Eggs');
  assert.equal(getDay(loaded, '2026-12-16').steps, 9000);
});

test('updateDay does not mutate the previous state', () => {
  const before = emptyState();
  const after = updateDay(before, '2026-12-16', (d) => {
    d.meals.push({ kcal: 1 });
    return d;
  });
  assert.equal(Object.keys(before.days).length, 0);
  assert.equal(after.days['2026-12-16'].meals.length, 1);
});

test('normalizeState fills missing profile fields and drops bad dates', () => {
  const s = normalizeState({
    profile: { weightKg: 60 },
    days: { 'not-a-date': {}, '2026-12-01': { meals: 'x', steps: '1200' } },
  });
  assert.equal(s.profile.weightKg, 60);
  assert.equal(s.profile.surplusKcal, 200);
  assert.deepEqual(Object.keys(s.days), ['2026-12-01']);
  assert.deepEqual(s.days['2026-12-01'], { meals: [], workouts: [], steps: 1200 });
});

test('normalizeState rejects non-objects', () => {
  assert.throws(() => normalizeState(null));
  assert.throws(() => normalizeState([1, 2]));
  assert.throws(() => normalizeState({ days: [] }));
});

test('normalizeState keeps valid scans and sessions and drops bad ones', () => {
  const s = normalizeState({
    scans: [{ date: '2026-11-01', weightKg: 55 }, { date: 'x', weightKg: 55 }, { date: '2026-11-02' }],
    sessions: {
      '2026-12-14': { day: 'A', sets: { squat: [{ kg: 40, reps: 8 }] } },
      '2026-12-15': { sets: {} },
      nope: { day: 'B' },
    },
  });
  assert.deepEqual(s.scans, [{ date: '2026-11-01', weightKg: 55 }]);
  assert.deepEqual(Object.keys(s.sessions), ['2026-12-14']);
});

test('old saves without scans or sessions still load', () => {
  const s = normalizeState({ profile: {}, days: {} });
  assert.deepEqual(s.scans, []);
  assert.deepEqual(s.sessions, {});
});
