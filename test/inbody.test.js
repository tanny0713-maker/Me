import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeScan, sortScans, scanDelta, assessProgress, profileFromScan } from '../src/inbody.js';

const scan = (o) => normalizeScan({ date: '2026-01-01', weightKg: 55, ...o });

test('normalizeScan derives percent from fat mass and lean mass', () => {
  const s = scan({ fatMassKg: 13.2, smmKg: '22.5' });
  assert.equal(s.bodyFatPct, 24);
  assert.equal(s.leanMassKg, 41.8);
  assert.equal(s.smmKg, 22.5);
});

test('normalizeScan derives fat mass from percent', () => {
  const s = scan({ bodyFatPct: 20 });
  assert.equal(s.fatMassKg, 11);
  assert.equal(s.leanMassKg, 44);
});

test('normalizeScan keeps both when both are entered and treats blanks as null', () => {
  const s = scan({ fatMassKg: 13, bodyFatPct: 23.8, bmr: '' });
  assert.equal(s.bodyFatPct, 23.8);
  assert.equal(s.bmr, null);
});

test('normalizeScan rejects missing date or weight', () => {
  assert.throws(() => normalizeScan({ weightKg: 55 }));
  assert.throws(() => normalizeScan({ date: '2026-01-01', weightKg: '' }));
});

test('sortScans orders by date and replaces same-day entries', () => {
  const out = sortScans([
    { date: '2026-03-01', weightKg: 56 },
    { date: '2026-01-01', weightKg: 55 },
    { date: '2026-03-01', weightKg: 56.5 },
  ]);
  assert.deepEqual(out.map((s) => [s.date, s.weightKg]), [['2026-01-01', 55], ['2026-03-01', 56.5]]);
});

test('scanDelta', () => {
  const d = scanDelta(scan({ smmKg: 22, fatMassKg: 13 }), scan({ weightKg: 55.6, smmKg: 22.7, fatMassKg: 12.8 }));
  assert.equal(d.weightKg, 0.6);
  assert.equal(d.smmKg, 0.7);
  assert.equal(d.fatMassKg, -0.2);
  assert.equal(d.bmr, null);
});

test('assessProgress: muscle up, fat steady is on track', () => {
  const a = assessProgress(scan({ smmKg: 22, bodyFatPct: 24 }), scan({ smmKg: 22.6, bodyFatPct: 24.2 }));
  assert.equal(a.status, 'on-track');
  assert.equal(a.muscle, 'up');
  assert.equal(a.fat, 'steady');
});

test('assessProgress: muscle and fat both up suggests a smaller surplus', () => {
  const a = assessProgress(scan({ smmKg: 22, bodyFatPct: 24 }), scan({ smmKg: 22.6, bodyFatPct: 25 }));
  assert.equal(a.status, 'adjust');
  assert.match(a.message, /smaller surplus/);
});

test('assessProgress: muscle down', () => {
  const a = assessProgress(scan({ smmKg: 22, bodyFatPct: 24 }), scan({ smmKg: 21.4, bodyFatPct: 24 }));
  assert.equal(a.status, 'adjust');
  assert.match(a.message, /protein/);
});

test('assessProgress: no change is steady; missing data is unknown', () => {
  assert.equal(assessProgress(scan({ smmKg: 22, bodyFatPct: 24 }), scan({ smmKg: 22.1, bodyFatPct: 24.2 })).status, 'steady');
  assert.equal(assessProgress(scan({}), scan({})).status, 'unknown');
  assert.equal(assessProgress(null, scan({})), null);
});

test('profileFromScan only copies what the scan has', () => {
  assert.deepEqual(profileFromScan(scan({ bodyFatPct: 24, bmr: 1250 })), {
    weightKg: 55,
    bodyFatPct: 24,
    measuredBmr: 1250,
  });
  assert.deepEqual(profileFromScan(scan({})), { weightKg: 55 });
});
