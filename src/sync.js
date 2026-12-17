// Optional sync for when the page runs as a Claude artifact. There, the
// page's private `db` keeps the log in the viewer's Claude account, so it
// survives across devices and browsers. Anywhere else (GitHub Pages, a local
// server) none of this is available and the app uses localStorage only.

/** True when a state holds anything the person entered. */
export function hasData(state) {
  return Boolean(
    state &&
      (Object.keys(state.days ?? {}).length ||
        (state.scans ?? []).length ||
        Object.keys(state.sessions ?? {}).length),
  );
}

/**
 * Decide what to show after the cloud answers.
 * - cloud has a saved log -> use it (it is the copy every device shares)
 * - cloud is empty but this browser has entries -> keep local and upload it
 * - both empty -> keep local, nothing to upload
 */
export function reconcile(local, remote) {
  if (remote) return { state: remote, upload: false };
  return { state: local, upload: hasData(local) };
}

/**
 * Serialises saves: at most one write in flight, and only the newest pending
 * state is written after it. `write` returns a promise.
 */
export function createSaver(write, onStatus = () => {}) {
  let pending = null;
  let running = false;
  async function run() {
    running = true;
    while (pending) {
      const next = pending;
      pending = null;
      try {
        onStatus('saving');
        await write(next);
        onStatus(pending ? 'saving' : 'saved');
      } catch (err) {
        onStatus('error', err);
      }
    }
    running = false;
  }
  return {
    save(state) {
      pending = state;
      if (!running) return run();
      return Promise.resolve();
    },
  };
}

import { estimateLoggedMinutes, strengthKcal } from './plan.js';

const PROFILE_KEYS = ['sex', 'age', 'heightCm', 'weightKg', 'bodyFatPct', 'measuredBmr', 'surplusKcal', 'proteinPerKg', 'fatPerKg'];
const SCAN_KEYS = ['weightKg', 'smmKg', 'fatMassKg', 'bodyFatPct', 'bmr', 'visceralFat', 'score'];
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '');
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * Merge entries Claude dropped into the inbox. Each entry has an `id` and a
 * `type` (default 'meal'):
 * - meal:    { date, name, kcal, protein, carbs, fat } (macros in grams)
 * - scan:    { date, weightKg, smmKg, fatMassKg, bodyFatPct, bmr, visceralFat, score }
 * - profile: any of { age, heightCm, weightKg, bodyFatPct, measuredBmr, ... }
 * - session: { date, title, note, warmups, minutes, replaceManual,
 *              exercises: [{ id, name, sets: [{ kg, reps }] }] }
 *            a workout logged freely; working sets only (warm-ups are a count).
 *            `minutes` is the real duration if known, otherwise it is
 *            estimated from the sets. `replaceManual` removes workouts typed
 *            in by hand that day (not tennis), when they were the same one.
 * - workout: same as session (newer name, so older open pages skip it)
 * - note:    { date, text } a note for the day
 * - meal_update: { date, name, kcal, protein, carbs, fat } fills in or fixes
 *            a meal already logged that day, matched by name (case and
 *            spacing ignored; the first match with no macros wins, else the
 *            first match). `index` (0-based) picks a meal instead of the name.
 *            Older open pages skip this type and leave it in the inbox.
 * Meals are merged once (by inboxId); scans replace a scan on the same date;
 * profile fields overwrite. Malformed entries are ignored and left alone.
 * Returns { state, added: [merged entries], done: [ids safe to delete] }.
 */
export function applyInbox(state, entries) {
  const seen = new Set();
  for (const day of Object.values(state.days ?? {})) {
    for (const m of day.meals ?? []) if (m.inboxId) seen.add(m.inboxId);
  }
  let next = state;
  const added = [];
  const done = [];
  for (const e of entries) {
    if (!e || typeof e.id !== 'string') continue;
    const type = e.type ?? 'meal';

    if (type === 'meal') {
      if (!isDate(e.date) || typeof e.name !== 'string' || !e.name.trim()) continue;
      done.push(e.id);
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      const day = next.days[e.date] ?? { meals: [], workouts: [], steps: 0 };
      const meal = {
        name: e.name.trim().slice(0, 120),
        kcal: num(e.kcal),
        protein: num(e.protein) ?? 0,
        carbs: num(e.carbs) ?? 0,
        fat: num(e.fat) ?? 0,
        inboxId: e.id,
      };
      next = { ...next, days: { ...next.days, [e.date]: { ...day, meals: [...day.meals, meal] } } };
      added.push({ type, ...e, ...meal });
    } else if (type === 'scan') {
      if (!isDate(e.date) || !(num(e.weightKg) > 0)) continue;
      const scan = { date: e.date };
      for (const k of SCAN_KEYS) if (num(e[k]) !== null) scan[k] = num(e[k]);
      next = { ...next, scans: [...(next.scans ?? []).filter((x) => x.date !== e.date), scan].sort((x, y) => x.date.localeCompare(y.date)) };
      done.push(e.id);
      added.push({ type, id: e.id, name: `InBody scan ${e.date}` });
    } else if (type === 'session' || type === 'workout') {
      if (!isDate(e.date) || !Array.isArray(e.exercises)) continue;
      const sets = {};
      const names = {};
      for (const x of e.exercises) {
        const name = typeof x?.name === 'string' ? x.name.trim().slice(0, 80) : '';
        const id = typeof x?.id === 'string' && /^[a-z0-9_]+$/.test(x.id) ? x.id : `custom_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
        const list = (Array.isArray(x?.sets) ? x.sets : [])
          .map((st) => ({ kg: num(st?.kg) ?? 0, reps: num(st?.reps) ?? 0 }))
          .filter((st) => st.reps > 0);
        if (!list.length || id === 'custom_') continue;
        sets[id] = list;
        names[id] = name || id;
      }
      if (!Object.keys(sets).length) continue;
      const warmups = Math.max(0, num(e.warmups) ?? 0);
      const given = num(e.minutes);
      const minutes = given > 0 && given <= 300 ? Math.round(given) : estimateLoggedMinutes(sets, warmups);
      const kcal = strengthKcal(minutes, next.profile.weightKg);
      const title = typeof e.title === 'string' && e.title.trim() ? e.title.trim().slice(0, 60) : 'Workout';
      const note = typeof e.note === 'string' ? e.note.trim().slice(0, 500) : '';
      next = {
        ...next,
        sessions: {
          ...next.sessions,
          [e.date]: { day: 'free', title, note, sets, names, warmups, ...(given > 0 ? { minutes } : {}) },
        },
      };
      const day = next.days[e.date] ?? { meals: [], workouts: [], steps: 0 };
      const workouts = [
        ...day.workouts.filter((w) => !w.fromPlan && !(e.replaceManual && !w.recurring)),
        { activity: 'strength_session', minutes, kcal, fromPlan: true, label: title },
      ];
      next = { ...next, days: { ...next.days, [e.date]: { ...day, workouts } } };
      done.push(e.id);
      added.push({ type, id: e.id, name: `${title} (${minutes} min, ${kcal} kcal)` });
    } else if (type === 'note') {
      if (!isDate(e.date) || typeof e.text !== 'string' || !e.text.trim()) continue;
      const day = next.days[e.date] ?? { meals: [], workouts: [], steps: 0 };
      const text = e.text.trim().slice(0, 500);
      if (!(day.note ?? '').includes(text)) {
        next = { ...next, days: { ...next.days, [e.date]: { ...day, note: day.note ? `${day.note}\n${text}` : text } } };
      }
      done.push(e.id);
      added.push({ type, id: e.id, name: 'a note' });
    } else if (type === 'meal_update') {
      if (!isDate(e.date)) continue;
      const day = next.days[e.date];
      const meals = day?.meals ?? [];
      const key = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      let i = Number.isInteger(e.index) && e.index >= 0 && e.index < meals.length ? e.index : -1;
      if (i < 0 && typeof e.name === 'string' && e.name.trim()) {
        const hits = meals.map((m, j) => [m, j]).filter(([m]) => key(m.name) === key(e.name));
        const blank = hits.find(([m]) => num(m.kcal) === null && !num(m.protein) && !num(m.carbs) && !num(m.fat));
        i = (blank ?? hits[0])?.[1] ?? -1;
      }
      if (i < 0) continue;
      const patch = {};
      for (const k of ['kcal', 'protein', 'carbs', 'fat']) if (k in e) patch[k] = k === 'kcal' ? num(e[k]) : num(e[k]) ?? 0;
      if (!Object.keys(patch).length) continue;
      const updated = meals.map((m, j) => (j === i ? { ...m, ...patch } : m));
      next = { ...next, days: { ...next.days, [e.date]: { ...day, meals: updated } } };
      done.push(e.id);
      added.push({ type, id: e.id, name: `${meals[i].name} updated` });
    } else if (type === 'profile') {
      const patch = {};
      for (const k of PROFILE_KEYS) {
        if (!(k in e)) continue;
        patch[k] = k === 'sex' ? (e.sex === 'male' ? 'male' : 'female') : num(e[k]);
      }
      if (!Object.keys(patch).length) continue;
      next = { ...next, profile: { ...next.profile, ...patch } };
      done.push(e.id);
      added.push({ type, id: e.id, name: 'profile update' });
    }
  }
  return { state: added.length ? next : state, added, done };
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

/**
 * Connect to the artifact's private db. Resolves null when not running as an
 * artifact, when signed out, or when anything fails.
 */
export async function connectCloud(timeoutMs = 10000) {
  try {
    const use = globalThis.claude?.use;
    if (typeof use !== 'function') return null;
    const [db, user] = await withTimeout(Promise.all([use('db'), use('user')]), timeoutMs);
    if (!db || !user) return null;
    const id = await user.id();
    if (!id) return null;
    const ref = db.doc(`data/users/${id}/me-log`);
    const inbox = ref.collection('inbox');
    return {
      /** Calls onEntries([{id, ...fields}]) whenever the inbox has entries. */
      watchInbox(onEntries) {
        return inbox.onSnapshot(
          (snap) => {
            if (!snap.empty) onEntries(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
          },
          () => {},
        );
      },
      async clearInbox(ids) {
        for (const docId of ids) await inbox.doc(docId).delete();
      },
      async load() {
        const snap = await withTimeout(ref.get(), timeoutMs);
        if (snap.metadata?.fromCache && !snap.exists) throw new Error('offline');
        return snap.exists ? JSON.parse(snap.data().json) : null;
      },
      async save(state) {
        await ref.set({ json: JSON.stringify(state), savedAt: Date.now() });
      },
    };
  } catch {
    return null;
  }
}

/** Save a backup file through the artifact's downloads capability, if any. */
export async function artifactDownloads() {
  try {
    const use = globalThis.claude?.use;
    return typeof use === 'function' ? await use('downloads') : null;
  } catch {
    return null;
  }
}
