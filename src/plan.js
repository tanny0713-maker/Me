// Full-body strength plan for lean-mass gain with extra work for glutes and
// shoulders: three sessions a week (A, B, C) on non-consecutive days, with
// double progression on every lift.

export const PLAN = {
  name: 'Full body, 3 days a week, glute and shoulder focus',
  notes: [
    'Train on 3 non-consecutive days, for example Mon / Wed / Fri.',
    'Every session trains the whole body, with extra sets for glutes and shoulders.',
    'Warm up 5–8 minutes, then 1–2 lighter ramp-up sets before the first lift.',
    'Finish each set with 1–3 reps in reserve: hard, but with clean form.',
    'Double progression: once every set reaches the top of the rep range, add weight next time.',
    'On other days aim for 7,000–10,000 steps; 1–2 easy 20–30 minute cardio sessions are optional.',
  ],
  days: {
    A: {
      title: 'Full body A: squat and hip thrust',
      minutes: 65,
      exercises: [
        { id: 'squat', name: 'Back or goblet squat', sets: 3, repMin: 6, repMax: 10, rest: 120, increment: 2.5, focus: 'glutes' },
        { id: 'hip_thrust', name: 'Barbell hip thrust', sets: 4, repMin: 8, repMax: 12, rest: 90, increment: 5, focus: 'glutes' },
        { id: 'rdl', name: 'Romanian deadlift', sets: 3, repMin: 8, repMax: 12, rest: 120, increment: 2.5, focus: 'glutes' },
        { id: 'db_bench', name: 'Dumbbell bench press', sets: 3, repMin: 8, repMax: 12, rest: 90, increment: 1 },
        { id: 'cable_row', name: 'Seated cable row', sets: 3, repMin: 10, repMax: 12, rest: 90, increment: 2.5 },
        { id: 'lateral_raise', name: 'Dumbbell lateral raise', sets: 3, repMin: 12, repMax: 20, rest: 60, increment: 1, focus: 'shoulders' },
        { id: 'plank', name: 'Plank', sets: 2, repMin: 30, repMax: 45, rest: 60, unit: 'sec' },
      ],
    },
    B: {
      title: 'Full body B: hinge and overhead press',
      minutes: 65,
      exercises: [
        { id: 'deadlift', name: 'Trap-bar or conventional deadlift', sets: 3, repMin: 5, repMax: 8, rest: 150, increment: 5, focus: 'glutes' },
        { id: 'db_ohp', name: 'Seated dumbbell shoulder press', sets: 4, repMin: 8, repMax: 12, rest: 90, increment: 1, focus: 'shoulders' },
        { id: 'split_squat', name: 'Bulgarian split squat, slight forward lean (per leg)', sets: 3, repMin: 8, repMax: 12, rest: 90, increment: 1, focus: 'glutes' },
        { id: 'lat_pulldown', name: 'Lat pulldown', sets: 3, repMin: 8, repMax: 12, rest: 90, increment: 2.5 },
        { id: 'cable_kickback', name: 'Cable glute kickback (per leg)', sets: 3, repMin: 12, repMax: 15, rest: 60, increment: 1, focus: 'glutes' },
        { id: 'rear_delt_fly', name: 'Rear delt fly (cable or dumbbell)', sets: 3, repMin: 12, repMax: 20, rest: 60, increment: 1, focus: 'shoulders' },
        { id: 'pallof', name: 'Pallof press (per side)', sets: 2, repMin: 10, repMax: 12, rest: 60, increment: 1 },
      ],
    },
    C: {
      title: 'Full body C: heavy glutes and shoulder volume',
      minutes: 65,
      exercises: [
        { id: 'hip_thrust_heavy', name: 'Hip thrust (heavy)', sets: 4, repMin: 6, repMax: 10, rest: 120, increment: 5, focus: 'glutes' },
        { id: 'leg_press', name: 'Leg press, feet high and wide', sets: 3, repMin: 10, repMax: 15, rest: 90, increment: 5, focus: 'glutes' },
        { id: 'arnold_press', name: 'Arnold press or landmine press', sets: 3, repMin: 8, repMax: 12, rest: 90, increment: 1, focus: 'shoulders' },
        { id: 'cs_row', name: 'Chest-supported dumbbell row', sets: 3, repMin: 10, repMax: 12, rest: 90, increment: 1 },
        { id: 'cable_abduction', name: 'Cable or machine hip abduction', sets: 3, repMin: 15, repMax: 20, rest: 60, increment: 2.5, focus: 'glutes' },
        { id: 'cable_lateral', name: 'Cable lateral raise (per arm)', sets: 3, repMin: 12, repMax: 20, rest: 60, increment: 1, focus: 'shoulders' },
        { id: 'dead_bug', name: 'Dead bug (per side)', sets: 2, repMin: 8, repMax: 10, rest: 60, unit: 'reps' },
      ],
    },
  },
};

export const DAY_ORDER = ['A', 'B', 'C'];

export function findExercise(id, plan = PLAN) {
  for (const day of Object.values(plan.days)) {
    const ex = day.exercises.find((e) => e.id === id);
    if (ex) return ex;
  }
  return null;
}

/** The session to do next: the one after the most recently logged session. */
export function nextPlanDay(sessions) {
  const dates = Object.keys(sessions ?? {}).sort();
  if (dates.length === 0) return DAY_ORDER[0];
  const last = sessions[dates[dates.length - 1]].day;
  const i = DAY_ORDER.indexOf(last);
  return DAY_ORDER[(i + 1) % DAY_ORDER.length];
}

/** Most recent logged sets for an exercise before `beforeDate`, or null. */
export function lastSetsFor(sessions, exerciseId, beforeDate) {
  const dates = Object.keys(sessions ?? {})
    .filter((d) => !beforeDate || d < beforeDate)
    .sort()
    .reverse();
  for (const d of dates) {
    const sets = (sessions[d].sets?.[exerciseId] ?? []).filter((s) => Number(s.reps) > 0);
    if (sets.length) return { date: d, sets };
  }
  return null;
}

const roundTo = (n, step) => Math.round(n / step) * step;

/**
 * Double progression. Given the last session's sets for an exercise:
 * - every set at or above repMax -> add `increment` kg and aim for repMin
 * - otherwise keep the weight and aim for one more rep than last time
 * Returns { kg, reps, note } (kg is null for body-weight or timed moves).
 */
export function suggestNext(exercise, last) {
  if (!last || last.sets.length === 0) {
    const note =
      exercise.unit === 'sec'
        ? 'First time: hold with good form and stop before it breaks down.'
        : 'First time: pick a weight you could lift 2–3 more reps with.';
    return { kg: null, reps: exercise.repMin, note };
  }
  const sets = last.sets.slice(0, exercise.sets);
  const weights = sets.map((s) => Number(s.kg) || 0);
  const topKg = Math.max(...weights);
  const minReps = Math.min(...sets.map((s) => Number(s.reps) || 0));
  const allTop = sets.length >= exercise.sets && minReps >= exercise.repMax;

  if (allTop) {
    if (exercise.unit === 'sec' || !exercise.increment || topKg === 0) {
      return {
        kg: topKg || null,
        reps: exercise.repMax,
        note: 'Top of the range on every set: make it harder (longer hold, slower tempo or added load).',
      };
    }
    return {
      kg: roundTo(topKg + exercise.increment, 0.5),
      reps: exercise.repMin,
      note: `All sets hit ${exercise.repMax}: add ${exercise.increment} kg.`,
    };
  }
  const target = Math.min(exercise.repMax, minReps + 1);
  return {
    kg: topKg || null,
    reps: Math.max(exercise.repMin, target),
    note: 'Same weight, aim for one more rep on your weakest set.',
  };
}

/** Total volume (kg x reps) of a logged session. */
export function sessionVolume(session) {
  let v = 0;
  for (const sets of Object.values(session?.sets ?? {})) {
    for (const s of sets) v += (Number(s.kg) || 0) * (Number(s.reps) || 0);
  }
  return Math.round(v);
}

/** Working sets per week for each focus area (glutes, shoulders). */
export function weeklySetsByFocus(plan = PLAN) {
  const out = {};
  for (const day of Object.values(plan.days)) {
    for (const ex of day.exercises) {
      if (ex.focus) out[ex.focus] = (out[ex.focus] ?? 0) + ex.sets;
    }
  }
  return out;
}
