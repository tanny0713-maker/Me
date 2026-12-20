// Pure calculation helpers for the daily log. No DOM access here, so every
// function can be unit tested with `node --test`.

/** Exercise intensities in METs (Compendium of Physical Activities, 2011). */
export const ACTIVITIES = {
  strength_session: { label: 'Strength session (full body)', met: 5.0 },
  strength_heavy: { label: 'Strength training (heavy)', met: 6.0 },
  strength_moderate: { label: 'Strength training (moderate)', met: 3.5 },
  hiit: { label: 'HIIT / circuit', met: 8.0 },
  intervals: { label: 'Interval cardio', met: 7.0 },
  // InBody lists tennis at 173 kcal per 30 min at 57.6 kg, which is MET 6.0.
  // Fontana's own figure for her 1-on-1 lessons: about 350 kcal an hour.
  tennis: { label: 'Tennis', met: 6.0, kcalPerHour: 350 },
  running: { label: 'Running (~9 km/h)', met: 8.8 },
  cycling: { label: 'Cycling (moderate)', met: 6.8 },
  walking_brisk: { label: 'Brisk walk', met: 4.3 },
  pilates: { label: 'Pilates', met: 3.0 },
  yoga: { label: 'Yoga', met: 2.5 },
  swimming: { label: 'Swimming (moderate)', met: 5.8 },
  stairs: { label: 'Stair climber', met: 9.0 },
};

/** Sedentary multiplier applied to BMR before adding logged activity. */
export const BASELINE_FACTOR = 1.2;

/** Rough energy cost of walking: kcal per step per kg of body weight. */
export const KCAL_PER_STEP_PER_KG = 0.0005;

/** Energy per gram of each macronutrient. */
export const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 };

export const DEFAULT_PROFILE = {
  sex: 'female',
  age: 38,
  heightCm: 163,
  weightKg: 55,
  bodyFatPct: null, // from an InBody scan, optional
  measuredBmr: null, // "Basal metabolic rate" from an InBody scan, optional
  surplusKcal: 200, // lean-gain surplus on top of daily burn
  proteinPerKg: 1.6, // 1.6 g/kg is enough for muscle gain; raise slowly if you can
  fatPerKg: 0.8, // minimum fat for hormones; the rest of the calories go to carbs
  // Regular activities on fixed weekdays (0 = Sunday): offered as one tap.
  recurring: [
    { weekday: 1, activity: 'tennis', minutes: 60 },
    { weekday: 6, activity: 'tennis', minutes: 60 },
  ],
};

/**
 * Easy protein add-ons for a carb-lover: each is one tap in the log.
 * Values are typical per serving and are meant as estimates.
 */
export const PROTEIN_QUICK_ADDS = [
  { name: 'Greek yogurt, 170 g', kcal: 100, protein: 17, carbs: 6, fat: 0.7 },
  { name: 'Protein shake (1 scoop + water)', kcal: 120, protein: 24, carbs: 3, fat: 1.5 },
  { name: '2 eggs', kcal: 140, protein: 12, carbs: 1, fat: 10 },
  { name: 'Chicken breast, 100 g cooked', kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
  { name: 'Firm tofu, 150 g', kcal: 145, protein: 17, carbs: 3, fat: 8 },
  { name: 'Soy milk, 250 ml', kcal: 100, protein: 8, carbs: 4, fat: 4 },
  { name: 'Tuna, 1 can drained', kcal: 120, protein: 26, carbs: 0, fat: 1 },
  { name: 'Edamame, 100 g', kcal: 120, protein: 11, carbs: 9, fat: 5 },
];

const round = (n) => Math.round(n);
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/** Lean body mass in kg, or null when body fat is unknown. */
export function leanMassKg(profile) {
  const bf = num(profile.bodyFatPct);
  if (bf === null || !(bf > 0 && bf < 100)) return null;
  return profile.weightKg * (1 - bf / 100);
}

/**
 * Basal metabolic rate in kcal/day, using the best data available:
 * 1. a measured BMR (e.g. printed on an InBody report),
 * 2. Katch-McArdle from lean mass when body fat % is known,
 * 3. Mifflin-St Jeor from weight, height, age and sex.
 * Returns { kcal, method }.
 */
export function bmr(profile) {
  const measured = num(profile.measuredBmr);
  if (measured !== null && measured > 0) {
    return { kcal: round(measured), method: 'measured' };
  }
  const lbm = leanMassKg(profile);
  if (lbm !== null) {
    return { kcal: round(370 + 21.6 * lbm), method: 'katch-mcardle' };
  }
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age;
  const kcal = profile.sex === 'male' ? base + 5 : base - 161;
  return { kcal: round(kcal), method: 'mifflin-st-jeor' };
}

/**
 * Calories burned by one workout entry. Uses (MET - 1) so the resting
 * energy already counted in BMR is not counted twice.
 */
export function workoutKcal(workout, weightKg) {
  if (num(workout.kcal) !== null) return round(Number(workout.kcal));
  const activity = ACTIVITIES[workout.activity];
  const minutes = Number(workout.minutes) || 0;
  if (!activity || minutes <= 0) return 0;
  if (activity.kcalPerHour) return round(activity.kcalPerHour * (minutes / 60));
  return round((activity.met - 1) * weightKg * (minutes / 60));
}

export function stepsKcal(steps, weightKg) {
  const n = Number(steps) || 0;
  if (n <= 0) return 0;
  return round(n * weightKg * KCAL_PER_STEP_PER_KG);
}

/** Calories of a meal: explicit kcal wins, otherwise derived from macros. */
export function mealKcal(meal) {
  if (num(meal.kcal) !== null) return round(Number(meal.kcal));
  return round(
    (Number(meal.protein) || 0) * KCAL_PER_GRAM.protein +
      (Number(meal.carbs) || 0) * KCAL_PER_GRAM.carbs +
      (Number(meal.fat) || 0) * KCAL_PER_GRAM.fat,
  );
}

/**
 * Daily macro targets in grams for a calorie target: protein and a fat
 * minimum from body weight, and every remaining calorie as carbs.
 */
export function macroTargets(profile, targetKcal) {
  const protein = round(profile.weightKg * (Number(profile.proteinPerKg) || 0));
  const fat = round(profile.weightKg * (Number(profile.fatPerKg) || 0));
  const left = targetKcal - protein * KCAL_PER_GRAM.protein - fat * KCAL_PER_GRAM.fat;
  const carbs = Math.max(0, round(left / KCAL_PER_GRAM.carbs));
  return { protein, fat, carbs };
}

/** Weekday (0 = Sunday) of an ISO date, independent of time zone. */
export function weekdayOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Whether a date is a training or a rest day. A logged workout always makes
 * it training; otherwise the person's own choice wins over the schedule.
 * scheduled: 'tennis' for a planned lesson, true for a planned session, else false.
 * Types: 'train' (full body), 'tennis' or 'rest'; tennis counts as training.
 */
export function dayType(day, scheduled) {
  const workouts = day?.workouts ?? [];
  if (workouts.length > 0) {
    const onlyTennis = workouts.every((w) => w.activity === 'tennis');
    return { type: onlyTennis ? 'tennis' : 'train', locked: true, chosen: false };
  }
  if (['train', 'rest', 'tennis'].includes(day?.dayType)) return { type: day.dayType, locked: false, chosen: true };
  const auto = scheduled === 'tennis' ? 'tennis' : scheduled ? 'train' : 'rest';
  return { type: auto, locked: false, chosen: false };
}

/** Recurring activities planned for a date that are not logged yet. */
export function pendingRecurring(profile, day, iso) {
  const wd = weekdayOf(iso);
  return (profile.recurring ?? []).filter(
    (r) => r.weekday === wd && !(day?.workouts ?? []).some((w) => w.activity === r.activity && w.recurring),
  );
}

/**
 * Full summary of one day.
 * day = { meals: [...], workouts: [...], steps }
 * balance = intake - burn (positive is a surplus, negative a deficit)
 * vsTarget = intake - target (positive means over the target)
 */
export function summarizeDay(day, profile, opts = {}) {
  const meals = day?.meals ?? [];
  const workouts = day?.workouts ?? [];
  const { kcal: bmrKcal, method: bmrMethod } = bmr(profile);

  const baseline = round(bmrKcal * BASELINE_FACTOR);
  const exercise = workouts.reduce((s, w) => s + workoutKcal(w, profile.weightKg), 0);
  const steps = stepsKcal(day?.steps, profile.weightKg);
  const burn = baseline + exercise + steps;

  const intake = meals.reduce((s, m) => s + mealKcal(m), 0);
  const protein = round(meals.reduce((s, m) => s + (Number(m.protein) || 0), 0));
  const carbs = round(meals.reduce((s, m) => s + (Number(m.carbs) || 0), 0));
  const fat = round(meals.reduce((s, m) => s + (Number(m.fat) || 0), 0));

  // A planned training day that has nothing logged yet still gets fuel for
  // the session ahead; once a workout is logged its real burn is used.
  const planned = exercise === 0 ? Math.max(0, round(Number(opts.plannedKcal) || 0)) : 0;
  const target = burn + planned + round(Number(profile.surplusKcal) || 0);
  const macros = macroTargets(profile, target);

  return {
    bmr: bmrKcal,
    bmrMethod,
    baseline,
    exercise,
    steps,
    burn,
    planned,
    intake,
    protein,
    carbs,
    fat,
    target,
    proteinTarget: macros.protein,
    carbsTarget: macros.carbs,
    fatTarget: macros.fat,
    proteinGap: Math.max(0, macros.protein - protein),
    balance: intake - burn,
    vsTarget: intake - target,
  };
}

/**
 * Summary of a run of days (e.g. the last 7). Days with no meals logged are
 * skipped so a forgotten day doesn't look like a huge deficit.
 * days = { 'YYYY-MM-DD': day }
 */
export function summarizeRange(days, dates, profile) {
  const rows = dates.map((date) => ({ date, ...summarizeDay(days[date], profile) }));
  const logged = rows.filter((r) => (days[r.date]?.meals ?? []).length > 0);
  const total = logged.reduce((s, r) => s + r.balance, 0);
  const avgProtein = logged.length
    ? round(logged.reduce((s, r) => s + r.protein, 0) / logged.length)
    : 0;
  return {
    rows,
    loggedDays: logged.length,
    totalBalance: total,
    avgBalance: logged.length ? round(total / logged.length) : 0,
    avgProtein,
    // 7700 kcal is roughly 1 kg of body tissue change.
    estWeightChangeKg: Math.round((total / 7700) * 100) / 100,
  };
}

/** The `count` ISO dates ending at `endIso`, oldest first. */
export function lastNDates(endIso, count) {
  const [y, m, d] = endIso.split('-').map(Number);
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1, d - i));
    out.push(dt.toISOString().slice(0, 10));
  }
  return out;
}
