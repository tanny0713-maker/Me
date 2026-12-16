// Full-body strength plan for lean-mass gain with extra work for glutes and
// shoulders: three sessions a week (A, B, C) on non-consecutive days, with
// double progression on every lift.

// Each exercise lists `alts`: swap options for different equipment or
// comfort. An alt inherits sets / reps / rest / focus from its main exercise
// unless it sets its own. `increment` is the kg to add when progressing;
// no increment means body weight (progress with reps, tempo or a band).
export const PLAN = {
  name: 'Full body, 3 days a week, glute and shoulder focus',
  // The week, built around tennis lessons on Monday and Saturday.
  // Day keys: 0 = Sunday ... 6 = Saturday.
  week: {
    0: { session: 'A', note: 'Full body A. Shoulder work is light (lateral raises only) before Monday tennis.' },
    1: { tennis: true, note: 'Tennis lesson, 1 hour.' },
    2: { session: 'B', note: 'Full body B: the heaviest shoulder day, far from the next tennis lesson.' },
    3: { rest: true, note: 'Rest: walk 7,000–10,000 steps.' },
    4: { session: 'C', note: 'Full body C.' },
    5: { rest: true, note: 'Rest before tennis: walk, stretch or easy zone 2 cardio.' },
    6: { tennis: true, note: 'Tennis lesson, 1 hour.' },
  },
  notes: [
    'Strength on Sunday, Tuesday and Thursday; tennis on Monday and Saturday counts as training too.',
    'No heavy pressing the day before tennis, so your shoulders are fresh for serving.',
    'Every session trains the whole body, with extra sets for glutes and shoulders.',
    'Swap any exercise for one of its options if the equipment is busy or it does not feel right.',
    'Warm up 5–8 minutes, then 1–2 lighter ramp-up sets before the first lift.',
    'Finish each set with 1–3 reps in reserve: hard, but with clean form.',
    'Rest the time shown between sets. Tap the timer to count it down.',
    'Double progression: once every set reaches the top of the rep range, add weight next time.',
    'Finish with one interval option (optional), and aim for 7,000–10,000 steps on other days.',
  ],
  days: {
    A: {
      title: 'Full body A: squat and hip thrust',
      exercises: [
        { id: 'squat', name: 'Back squat', sets: 3, repMin: 6, repMax: 10, rest: 120, increment: 2.5, focus: 'glutes',
          alts: [
            { id: 'goblet_squat', name: 'Goblet squat (dumbbell)', repMin: 8, repMax: 12, rest: 90, increment: 1 },
            { id: 'smith_squat', name: 'Smith machine squat', increment: 2.5 },
            { id: 'hack_squat', name: 'Hack squat machine', repMin: 8, repMax: 12, increment: 5 },
          ] },
        { id: 'hip_thrust', name: 'Barbell hip thrust', sets: 4, repMin: 8, repMax: 12, rest: 90, increment: 5, focus: 'glutes',
          alts: [
            { id: 'hip_thrust_machine', name: 'Hip thrust machine', increment: 5 },
            { id: 'sl_hip_thrust', name: 'Single-leg hip thrust (per leg)', repMin: 10, repMax: 15, increment: 1 },
            { id: 'band_glute_bridge', name: 'Banded glute bridge (body weight)', repMin: 15, repMax: 25, rest: 60 },
          ] },
        { id: 'rdl', name: 'Romanian deadlift (barbell)', sets: 3, repMin: 8, repMax: 12, rest: 120, increment: 2.5, focus: 'glutes',
          alts: [
            { id: 'db_rdl', name: 'Dumbbell Romanian deadlift', increment: 1 },
            { id: 'sl_rdl', name: 'Single-leg Romanian deadlift (per leg)', repMin: 8, repMax: 10, rest: 90, increment: 1 },
            { id: 'pull_through', name: 'Cable pull-through', repMin: 12, repMax: 15, rest: 90, increment: 2.5 },
          ] },
        { id: 'db_bench', name: 'Dumbbell bench press', sets: 3, repMin: 8, repMax: 12, rest: 90, increment: 1,
          alts: [
            { id: 'machine_chest', name: 'Machine chest press', increment: 2.5 },
            { id: 'bench_press', name: 'Barbell bench press', repMin: 6, repMax: 10, rest: 120, increment: 2.5 },
            { id: 'push_up', name: 'Push-up (knees or full)', repMin: 6, repMax: 15, rest: 60 },
          ] },
        { id: 'cable_row', name: 'Seated cable row', sets: 3, repMin: 10, repMax: 12, rest: 90, increment: 2.5,
          alts: [
            { id: 'db_row', name: 'One-arm dumbbell row (per arm)', increment: 1 },
            { id: 'machine_row', name: 'Machine row', increment: 2.5 },
            { id: 'inverted_row', name: 'Inverted or TRX row (body weight)', repMin: 8, repMax: 15 },
          ] },
        { id: 'lateral_raise', name: 'Dumbbell lateral raise', sets: 3, repMin: 12, repMax: 20, rest: 60, increment: 1, focus: 'shoulders',
          alts: [
            { id: 'cable_lateral', name: 'Cable lateral raise (per arm)', increment: 1 },
            { id: 'machine_lateral', name: 'Machine lateral raise', increment: 2.5 },
            { id: 'lean_lateral', name: 'Lean-away lateral raise (per arm)', increment: 1 },
          ] },
        { id: 'plank', name: 'Plank', sets: 2, repMin: 30, repMax: 45, rest: 60, unit: 'sec',
          alts: [
            { id: 'side_plank', name: 'Side plank (per side)', repMin: 20, repMax: 40 },
            { id: 'ab_rollout', name: 'Ab wheel rollout', repMin: 6, repMax: 10, unit: 'reps' },
          ] },
      ],
    },
    B: {
      title: 'Full body B: hinge and overhead press',
      exercises: [
        { id: 'deadlift', name: 'Trap-bar or conventional deadlift', sets: 3, repMin: 5, repMax: 8, rest: 150, increment: 5, focus: 'glutes',
          alts: [
            { id: 'sumo_deadlift', name: 'Sumo deadlift', increment: 5 },
            { id: 'kb_deadlift', name: 'Kettlebell deadlift', repMin: 8, repMax: 12, rest: 90, increment: 2 },
            { id: 'rack_pull', name: 'Rack pull (from knee height)', increment: 5 },
          ] },
        { id: 'db_ohp', name: 'Seated dumbbell shoulder press', sets: 4, repMin: 8, repMax: 12, rest: 90, increment: 1, focus: 'shoulders',
          alts: [
            { id: 'machine_ohp', name: 'Machine shoulder press', increment: 2.5 },
            { id: 'barbell_ohp', name: 'Standing barbell overhead press', repMin: 6, repMax: 10, rest: 120, increment: 2.5 },
            { id: 'landmine_press', name: 'Half-kneeling landmine press (per arm)', increment: 2.5 },
          ] },
        { id: 'split_squat', name: 'Bulgarian split squat, slight forward lean (per leg)', sets: 3, repMin: 8, repMax: 12, rest: 90, increment: 1, focus: 'glutes',
          alts: [
            { id: 'reverse_lunge', name: 'Dumbbell reverse lunge (per leg)', increment: 1 },
            { id: 'step_up', name: 'Dumbbell step-up, high box (per leg)', increment: 1 },
            { id: 'smith_split', name: 'Smith machine split squat (per leg)', increment: 2.5 },
          ] },
        { id: 'lat_pulldown', name: 'Lat pulldown', sets: 3, repMin: 8, repMax: 12, rest: 90, increment: 2.5,
          alts: [
            { id: 'assisted_pullup', name: 'Assisted pull-up (less assistance to progress)', repMin: 5, repMax: 10 },
            { id: 'sa_pulldown', name: 'Single-arm cable pulldown (per arm)', increment: 1 },
            { id: 'band_pulldown', name: 'Band pulldown (body weight)', repMin: 12, repMax: 20, rest: 60 },
          ] },
        { id: 'cable_kickback', name: 'Cable glute kickback (per leg)', sets: 3, repMin: 12, repMax: 15, rest: 60, increment: 1, focus: 'glutes',
          alts: [
            { id: 'kickback_machine', name: 'Glute kickback machine (per leg)', increment: 2.5 },
            { id: 'back_extension', name: '45° back extension, glute-biased', repMin: 12, repMax: 20, increment: 2.5 },
            { id: 'donkey_kick', name: 'Banded donkey kick (per leg, body weight)', repMin: 15, repMax: 25 },
          ] },
        { id: 'rear_delt_fly', name: 'Rear delt fly (cable or dumbbell)', sets: 3, repMin: 12, repMax: 20, rest: 60, increment: 1, focus: 'shoulders',
          alts: [
            { id: 'face_pull', name: 'Cable face pull', increment: 2.5 },
            { id: 'reverse_pec_deck', name: 'Reverse pec deck', increment: 2.5 },
            { id: 'band_pull_apart', name: 'Band pull-apart (body weight)', repMin: 15, repMax: 25 },
          ] },
        { id: 'pallof', name: 'Pallof press (per side)', sets: 2, repMin: 10, repMax: 12, rest: 60, increment: 1,
          alts: [
            { id: 'bird_dog', name: 'Bird dog (per side)', repMin: 8, repMax: 12 },
            { id: 'suitcase_carry', name: 'Suitcase carry (per side, seconds)', repMin: 30, repMax: 45, unit: 'sec', increment: 2 },
          ] },
      ],
    },
    C: {
      title: 'Full body C: heavy glutes and shoulder volume',
      exercises: [
        { id: 'hip_thrust_heavy', name: 'Hip thrust (heavy)', sets: 4, repMin: 6, repMax: 10, rest: 120, increment: 5, focus: 'glutes',
          alts: [
            { id: 'hip_thrust_machine_heavy', name: 'Hip thrust machine (heavy)', increment: 5 },
            { id: 'smith_hip_thrust', name: 'Smith machine hip thrust', increment: 5 },
            { id: 'bb_glute_bridge', name: 'Barbell glute bridge (floor)', repMin: 8, repMax: 12, increment: 5 },
          ] },
        { id: 'leg_press', name: 'Leg press, feet high and wide', sets: 3, repMin: 10, repMax: 15, rest: 90, increment: 5, focus: 'glutes',
          alts: [
            { id: 'sumo_goblet', name: 'Sumo goblet squat', increment: 1 },
            { id: 'hack_squat_c', name: 'Hack squat machine', increment: 5 },
            { id: 'curtsy_lunge', name: 'Curtsy lunge (per leg)', repMin: 10, repMax: 12, increment: 1 },
          ] },
        { id: 'arnold_press', name: 'Arnold press', sets: 3, repMin: 8, repMax: 12, rest: 90, increment: 1, focus: 'shoulders',
          alts: [
            { id: 'landmine_press_c', name: 'Landmine press (per arm)', increment: 2.5 },
            { id: 'machine_ohp_c', name: 'Machine shoulder press', increment: 2.5 },
            { id: 'pike_push_up', name: 'Pike push-up (body weight)', repMin: 5, repMax: 12 },
          ] },
        { id: 'cs_row', name: 'Chest-supported dumbbell row', sets: 3, repMin: 10, repMax: 12, rest: 90, increment: 1,
          alts: [
            { id: 't_bar_row', name: 'T-bar row', repMin: 8, repMax: 12, increment: 2.5 },
            { id: 'wide_cable_row', name: 'Wide-grip cable row', increment: 2.5 },
            { id: 'machine_row_c', name: 'Machine row', increment: 2.5 },
          ] },
        { id: 'cable_abduction', name: 'Cable or machine hip abduction', sets: 3, repMin: 15, repMax: 20, rest: 60, increment: 2.5, focus: 'glutes',
          alts: [
            { id: 'band_abduction', name: 'Seated banded abduction (body weight)', repMin: 20, repMax: 30 },
            { id: 'side_lying_abduction', name: 'Side-lying hip abduction (per leg)', repMin: 15, repMax: 20 },
            { id: 'band_walk', name: 'Lateral band walk (steps per side)', repMin: 15, repMax: 20 },
          ] },
        { id: 'cable_lateral_c', name: 'Cable lateral raise (per arm)', sets: 3, repMin: 12, repMax: 20, rest: 60, increment: 1, focus: 'shoulders',
          alts: [
            { id: 'lateral_raise', name: 'Dumbbell lateral raise', increment: 1 },
            { id: 'y_raise', name: 'Incline Y-raise', repMin: 10, repMax: 15, increment: 1 },
            { id: 'partial_lateral', name: 'Lateral raise partials (burnout)', repMin: 15, repMax: 25, increment: 1 },
          ] },
        { id: 'dead_bug', name: 'Dead bug (per side)', sets: 2, repMin: 8, repMax: 10, rest: 60, unit: 'reps',
          alts: [
            { id: 'hanging_knee_raise', name: 'Hanging knee raise', repMin: 8, repMax: 15 },
            { id: 'plank_c', name: 'Plank', repMin: 30, repMax: 45, unit: 'sec' },
          ] },
      ],
    },
  },
  // Optional conditioning to finish a session. Work and rest in seconds.
  finishers: [
    { id: 'bike_sprints', name: 'Bike sprints', work: 20, rest: 40, rounds: 8, met: 10, restMet: 3,
      note: '20 s hard, 40 s easy pedalling, 8 rounds (8 min).' },
    { id: 'incline_walk', name: 'Incline treadmill intervals', work: 60, rest: 60, rounds: 6, met: 6.5, restMet: 3.5,
      note: '1 min fast incline walk, 1 min easy, 6 rounds (12 min). Joint friendly.' },
    { id: 'rower', name: 'Rower intervals', work: 30, rest: 60, rounds: 6, met: 9, restMet: 3,
      note: '30 s strong, 60 s easy rowing, 6 rounds (9 min).' },
    { id: 'kb_swing', name: 'Kettlebell swings (glutes)', work: 30, rest: 30, rounds: 10, met: 9.8, restMet: 2.5,
      note: '30 s of swings, 30 s rest, 10 rounds (10 min). Hips drive the bell.' },
    { id: 'zone2', name: 'Easy steady cardio (zone 2)', work: 900, rest: 0, rounds: 1, met: 5, restMet: 0,
      note: '15 min at a pace where you can still talk.' },
  ],
};

export const DAY_ORDER = ['A', 'B', 'C'];

// ---- more routines to pick from --------------------------------------------
// Built from the exercises above so each keeps its swap options and history.

function slotFrom(id, overrides = {}) {
  for (const day of ['A', 'B', 'C']) {
    for (const slot of PLAN.days[day].exercises) {
      const { alts = [], ...main } = slot;
      const opts = [main, ...alts.map((a) => ({ ...main, increment: undefined, unit: main.unit, ...a }))];
      const chosen = opts.find((o) => o.id === id);
      if (chosen) return { ...chosen, ...overrides, alts: opts.filter((o) => o.id !== id) };
    }
  }
  throw new Error(`unknown exercise ${id}`);
}

PLAN.days.G = {
  title: 'Glute day: squat, thrust and abduction',
  short: 'Glute day',
  exercises: [
    slotFrom('smith_squat'),
    slotFrom('split_squat', { sets: 2 }),
    slotFrom('hip_thrust', { sets: 3 }),
    slotFrom('cable_abduction'),
    slotFrom('cable_row', { sets: 2 }),
    slotFrom('rear_delt_fly'),
    slotFrom('lateral_raise', { sets: 2 }),
  ],
};
PLAN.days.D = {
  title: 'Dumbbells only (home or a busy gym)',
  short: 'Dumbbells',
  exercises: [
    slotFrom('goblet_squat'),
    slotFrom('db_rdl'),
    slotFrom('sl_hip_thrust'),
    slotFrom('db_ohp', { sets: 3 }),
    slotFrom('db_row'),
    slotFrom('lateral_raise'),
    slotFrom('reverse_lunge', { sets: 2 }),
  ],
};
PLAN.days.M = {
  title: 'Machine circuit (quick, about 45 min)',
  short: 'Machines',
  exercises: [
    slotFrom('leg_press', { rest: 75 }),
    slotFrom('hip_thrust_machine', { sets: 3, rest: 75 }),
    slotFrom('kickback_machine', { rest: 45 }),
    slotFrom('machine_ohp', { sets: 3, rest: 75 }),
    slotFrom('machine_row', { rest: 75 }),
    slotFrom('machine_lateral', { rest: 45 }),
    slotFrom('cable_abduction', { rest: 45 }),
  ],
};
PLAN.days.A.short = 'Full body A';
PLAN.days.B.short = 'Full body B';
PLAN.days.C.short = 'Full body C';

/** Every routine she can pick, in display order. */
export const ROUTINES = ['A', 'B', 'C', 'G', 'D', 'M'];

/** All the ways to do one exercise slot: the main exercise first, then
 * each alt with the main exercise's settings filled in. */
export function exerciseOptions(ex) {
  const { alts = [], ...main } = ex;
  return [main, ...alts.map((a) => ({ ...main, increment: undefined, unit: main.unit, ...a }))];
}

/** The option picked for a slot (by option id), or the main exercise. */
export function chooseOption(ex, choiceId) {
  const opts = exerciseOptions(ex);
  return opts.find((o) => o.id === choiceId) ?? opts[0];
}

/** Find an exercise (main or option) by id. */
export function findExercise(id, plan = PLAN) {
  for (const day of Object.values(plan.days)) {
    for (const ex of day.exercises) {
      const opt = exerciseOptions(ex).find((o) => o.id === id);
      if (opt) return opt;
    }
  }
  return null;
}

/** The planned session for a weekday (0 = Sunday), or null. */
export function scheduledSession(weekday, plan = PLAN) {
  return plan.week?.[weekday]?.session ?? null;
}

export function findFinisher(id, plan = PLAN) {
  return plan.finishers.find((f) => f.id === id) ?? null;
}

// ---- time and calories ------------------------------------------------------

/** Seconds of work in one set: timed holds use their seconds, reps ~3 s each. */
export function setWorkSeconds(ex, reps) {
  const r = Number(reps) || ex.repMin;
  return ex.unit === 'sec' ? r : r * 3;
}

/** MET for a full-body strength session including rest periods. */
export const STRENGTH_SESSION_MET = 5.0;
export const WARMUP_MINUTES = 8;

/**
 * Estimated minutes for a session. `done` maps option id -> array of sets
 * ({reps}); when nothing is logged yet the planned sets are used.
 * Rest is counted after every set but the last of each exercise.
 */
export function estimateSessionMinutes(exercises, done = null) {
  let secs = WARMUP_MINUTES * 60;
  for (const ex of exercises) {
    const sets = done ? done[ex.id] ?? [] : Array.from({ length: ex.sets }, () => ({ reps: ex.repMax }));
    if (!sets.length) continue;
    for (const s of sets) secs += setWorkSeconds(ex, s.reps);
    secs += (sets.length - 1) * ex.rest + 30; // + ~30 s to change over
  }
  return Math.round(secs / 60);
}

/** kcal above resting for an activity: (MET - 1) x kg x hours. */
export function activeKcal(met, weightKg, minutes) {
  return Math.round(Math.max(0, met - 1) * weightKg * (minutes / 60));
}

export function strengthKcal(minutes, weightKg) {
  return activeKcal(STRENGTH_SESSION_MET, weightKg, minutes);
}

export function finisherMinutes(f) {
  return Math.round(((f.work + f.rest) * f.rounds - f.rest) / 60) || Math.round(f.work / 60);
}

export function finisherKcal(f, weightKg) {
  const workMin = (f.work * f.rounds) / 60;
  const restMin = (f.rest * Math.max(0, f.rounds - 1)) / 60;
  return activeKcal(f.met, weightKg, workMin) + activeKcal(f.restMet || 1, weightKg, restMin);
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
  // Counts the main exercises; options share the same sets and focus.
  const out = {};
  for (const day of DAY_ORDER.map((k) => plan.days[k])) {
    for (const ex of day.exercises) {
      if (ex.focus) out[ex.focus] = (out[ex.focus] ?? 0) + ex.sets;
    }
  }
  return out;
}

/**
 * Minutes for a session logged freely (not from the A/B/C screen).
 * `sets` maps exercise id -> working sets; `warmups` is a count of warm-up
 * sets, which take time but don't count for progression. Unknown exercises
 * use 90 s rest.
 */
export function estimateLoggedMinutes(sets, warmups = 0) {
  let secs = WARMUP_MINUTES * 60 + warmups * 60;
  for (const [id, list] of Object.entries(sets ?? {})) {
    if (!list.length) continue;
    const ex = findExercise(id) ?? { rest: 90 };
    for (const st of list) secs += setWorkSeconds(ex, st.reps);
    secs += (list.length - 1) * ex.rest + 30;
  }
  return Math.round(secs / 60);
}
