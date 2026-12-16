// The person's goal: lean mass (glutes and shoulders) while keeping body fat
// low. Pure helpers that compare InBody scans with the goal numbers.

export const GOAL_TEXT = 'Gain lean muscle, with extra focus on glutes and shoulders, while keeping body fat low.';

/** Goal numbers from a profile, each a number or null when not set. */
export function readGoal(profile) {
  const g = profile?.goal ?? {};
  const num = (v) => (v === null || v === undefined || v === '' || !(Number(v) > 0) ? null : Number(v));
  return { weightKg: num(g.weightKg), bodyFatPct: num(g.bodyFatPct), smmKg: num(g.smmKg) };
}

const r1 = (n) => Math.round(n * 10) / 10;

/**
 * Progress from the first scan to the latest one, toward each goal number.
 * scans: sorted oldest first. Returns rows of
 * { key, label, unit, start, now, goal, left, pct, dir } where dir is the
 * wanted direction ('up' or 'down'), left is how far is still to go in that
 * direction (0 when reached) and pct is 0..1 of the way from start to goal.
 */
export function goalProgress(scans, goal) {
  const first = scans[0];
  const last = scans.at(-1);
  const defs = [
    ['smmKg', 'Muscle (SMM)', 'kg', 'up'],
    ['bodyFatPct', 'Body fat', '%', 'down'],
    ['weightKg', 'Weight', 'kg', null],
  ];
  return defs.map(([key, label, unit, wanted]) => {
    const now = last?.[key] ?? null;
    const start = first?.[key] ?? null;
    const target = goal[key];
    if (now === null || target === null) return { key, label, unit, start, now, goal: target, left: null, pct: null, dir: null };
    // Muscle is at least the goal, body fat at most; weight heads toward it.
    const dir = wanted ?? (target >= (start ?? now) ? 'up' : 'down');
    const left = Math.max(0, r1(dir === 'up' ? target - now : now - target));
    const span = Math.abs(target - (start ?? now));
    const done = dir === 'up' ? now - (start ?? now) : (start ?? now) - now;
    const pct = left === 0 ? 1 : span > 0 ? Math.min(1, Math.max(0, done / span)) : 0;
    return { key, label, unit, start, now, goal: target, left, pct, dir };
  });
}
