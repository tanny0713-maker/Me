// Persistence for the daily log. Data lives only in the browser's
// localStorage (nothing is sent anywhere). The storage object is injectable
// so the module can be tested in Node.

import { DEFAULT_PROFILE } from './calc.js';

export const STORAGE_KEY = 'me-daily-log-v1';

export function emptyState() {
  return { version: 1, profile: { ...DEFAULT_PROFILE }, days: {}, scans: [], sessions: {}, planChoices: {} };
}

export function emptyDay() {
  return { meals: [], workouts: [], steps: 0 };
}

/** Validate and normalise parsed data; throws on anything unusable. */
export function normalizeState(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Not a valid log file');
  }
  if (data.days !== undefined && (typeof data.days !== 'object' || Array.isArray(data.days))) {
    throw new Error('Not a valid log file: "days" must be an object');
  }
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
  const days = {};
  for (const [date, day] of Object.entries(data.days ?? {})) {
    if (!isDate(date)) continue;
    days[date] = {
      meals: Array.isArray(day?.meals) ? day.meals : [],
      workouts: Array.isArray(day?.workouts) ? day.workouts : [],
      steps: Number(day?.steps) || 0,
      ...(typeof day?.note === 'string' && day.note ? { note: day.note } : {}),
      ...(day?.dayType === 'train' || day?.dayType === 'rest' ? { dayType: day.dayType } : {}),
    };
  }
  const scans = Array.isArray(data.scans)
    ? data.scans.filter((sc) => sc && isDate(sc.date) && Number(sc.weightKg) > 0)
    : [];
  const sessions = {};
  if (data.sessions && typeof data.sessions === 'object' && !Array.isArray(data.sessions)) {
    for (const [date, sess] of Object.entries(data.sessions)) {
      if (!isDate(date) || !sess || typeof sess.day !== 'string') continue;
      sessions[date] = { ...sess, sets: sess.sets && typeof sess.sets === 'object' ? sess.sets : {} };
    }
  }
  return {
    version: 1,
    profile: { ...DEFAULT_PROFILE, ...(data.profile ?? {}) },
    days,
    scans,
    sessions,
    planChoices: Object.fromEntries(
      Object.entries(data.planChoices ?? {}).filter(([k, v]) => typeof k === 'string' && typeof v === 'string'),
    ),
  };
}

export function loadState(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return emptyState();
  try {
    return normalizeState(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

export function saveState(storage, state) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function getDay(state, date) {
  return state.days[date] ?? emptyDay();
}

/** Return a new state with `date` replaced by the result of `fn(day)`. */
export function updateDay(state, date, fn) {
  const next = fn(structuredClone(getDay(state, date)));
  return { ...state, days: { ...state.days, [date]: next } };
}
