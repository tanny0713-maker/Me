// InBody scan history: normalising entries, comparing scans and judging
// progress toward "more lean mass, low body fat". Pure functions only.

/** Fields of one scan, as printed on an InBody 270/380 report. */
export const SCAN_FIELDS = [
  { key: 'weightKg', label: 'Weight', unit: 'kg' },
  { key: 'smmKg', label: 'Skeletal muscle mass', unit: 'kg' },
  { key: 'fatMassKg', label: 'Body fat mass', unit: 'kg' },
  { key: 'bodyFatPct', label: 'Percent body fat', unit: '%' },
  { key: 'bmr', label: 'Basal metabolic rate', unit: 'kcal' },
  { key: 'visceralFat', label: 'Visceral fat level', unit: '' },
  { key: 'score', label: 'InBody score', unit: '/100' },
];

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * Clean up a scan: numbers as numbers, and fill body fat % from fat mass
 * (or the other way round) when only one was entered. Also derives fat-free
 * mass, which is the "lean mass" we are trying to grow.
 */
export function normalizeScan(scan) {
  if (!scan || !/^\d{4}-\d{2}-\d{2}$/.test(scan.date ?? '')) {
    throw new Error('A scan needs a date (YYYY-MM-DD)');
  }
  const out = { date: scan.date };
  for (const { key } of SCAN_FIELDS) out[key] = num(scan[key]);
  if (!(out.weightKg > 0)) throw new Error('A scan needs a weight');

  if (out.bodyFatPct === null && out.fatMassKg !== null) {
    out.bodyFatPct = r1((out.fatMassKg / out.weightKg) * 100);
  } else if (out.fatMassKg === null && out.bodyFatPct !== null) {
    out.fatMassKg = r1((out.weightKg * out.bodyFatPct) / 100);
  }
  out.leanMassKg = out.fatMassKg === null ? null : r1(out.weightKg - out.fatMassKg);
  return out;
}

/** Oldest first; a later entry for the same date replaces the earlier one. */
export function sortScans(scans) {
  const byDate = new Map();
  for (const s of scans) byDate.set(s.date, s);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Differences cur - prev for every numeric field both scans have. */
export function scanDelta(prev, cur) {
  const keys = [...SCAN_FIELDS.map((f) => f.key), 'leanMassKg'];
  const d = {};
  for (const k of keys) {
    d[k] = prev?.[k] != null && cur?.[k] != null ? r1(cur[k] - prev[k]) : null;
  }
  return d;
}

/**
 * Judge a change between two scans against the goal.
 * Small changes (within typical InBody day-to-day noise) count as "steady".
 */
export const NOISE = { smmKg: 0.3, fatMassKg: 0.3, bodyFatPct: 0.5 };

export function assessProgress(prev, cur) {
  if (!prev || !cur) return null;
  const d = scanDelta(prev, cur);
  const muscle = d.smmKg === null ? null : d.smmKg > NOISE.smmKg ? 'up' : d.smmKg < -NOISE.smmKg ? 'down' : 'steady';
  const fat = d.bodyFatPct === null ? null : d.bodyFatPct > NOISE.bodyFatPct ? 'up' : d.bodyFatPct < -NOISE.bodyFatPct ? 'down' : 'steady';

  let status;
  let message;
  if (muscle === null || fat === null) {
    status = 'unknown';
    message = 'Add skeletal muscle mass and body fat to both scans to see progress.';
  } else if (muscle === 'up' && fat !== 'up') {
    status = 'on-track';
    message = 'Muscle up without adding body fat. Keep the current surplus.';
  } else if (muscle === 'up' && fat === 'up') {
    status = 'adjust';
    message = 'Muscle is up but so is body fat. Try a smaller surplus (about 100 kcal less a day).';
  } else if (fat === 'up') {
    status = 'adjust';
    message = 'Body fat is up without a muscle gain. Lower the surplus and check training volume and protein.';
  } else if (muscle === 'down') {
    status = 'adjust';
    message = 'Muscle is down. Check you are hitting protein and not eating below your burn.';
  } else if (fat === 'down') {
    status = 'on-track';
    message = 'Body fat down with muscle held. If muscle gain is the priority, a small surplus helps.';
  } else {
    status = 'steady';
    message = 'Little change. If this lasts more than 6 weeks, add about 100 kcal a day.';
  }
  return { status, message, muscle, fat, delta: d };
}

/** Profile fields that a scan can fill in for the calorie calculations. */
export function profileFromScan(scan) {
  const out = { weightKg: scan.weightKg };
  if (scan.bodyFatPct != null) out.bodyFatPct = scan.bodyFatPct;
  if (scan.bmr != null) out.measuredBmr = scan.bmr;
  return out;
}
