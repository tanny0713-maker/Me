import {
  ACTIVITIES,
  PROTEIN_QUICK_ADDS,
  summarizeDay,
  summarizeRange,
  lastNDates,
  weekdayOf,
  pendingRecurring,
  workoutKcal,
  dayType,
} from './calc.js';
import { foodPrompt, readEstimate } from './food.js';
import { GOAL_TEXT, readGoal, goalProgress } from './goal.js';
import { loadState, saveState, getDay, updateDay, normalizeState } from './store.js';
import { SCAN_FIELDS, normalizeScan, sortScans, assessProgress, profileFromScan } from './inbody.js';
import {
  PLAN,
  DAY_ORDER,
  nextPlanDay,
  lastSetsFor,
  suggestNext,
  sessionVolume,
  weeklySetsByFocus,
  exerciseOptions,
  chooseOption,
  findFinisher,
  estimateSessionMinutes,
  strengthKcal,
  finisherKcal,
  finisherMinutes,
  scheduledSession,
  findExercise,
  ROUTINES,
} from './plan.js';
import { restPhases, intervalPhases, phaseAt, formatClock } from './timer.js';
import { lineChart } from './chart.js';
import { connectCloud, reconcile, createSaver, artifactDownloads, applyInbox } from './sync.js';

const $ = (sel) => document.querySelector(sel);
const fmt = (n) => Math.round(n).toLocaleString();
const fmt1 = (n) => (Number.isInteger(n) ? n.toLocaleString() : n.toFixed(1));
const signed = (n) => (n > 0 ? `+${fmt(n)}` : fmt(n));

function localIso(d = new Date()) {
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
}

function shiftIso(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// localStorage can be missing or throw (private mode, sandboxed frames):
// fall back to memory so the page still works.
const storage = (() => {
  try {
    const t = '__me_test__';
    localStorage.setItem(t, t);
    localStorage.removeItem(t);
    return localStorage;
  } catch {
    const mem = {};
    return { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = String(v)) };
  }
})();

let state = loadState(storage);
let cloudSaver = null;
let edited = false; // an entry was made before the cloud copy arrived
let date = localIso();
let tab = 'log';
let planDay = null; // session picked in the plan tab; null = automatic
let tennisMode = null; // Tennis picked (true) or a routine picked (false); null = automatic

function commit(next) {
  state = next;
  edited = true;
  saveState(storage, state);
  cloudSaver?.save(state);
  render();
}

function formValues(form) {
  const out = {};
  for (const [k, v] of new FormData(form).entries()) out[k] = typeof v === 'string' ? v.trim() : v;
  return out;
}

const numOrNull = (v) => (v === '' || v === undefined ? null : Number(v));

// ---- rendering -----------------------------------------------------------

function entryItem(text, detail, onRemove, onEdit) {
  const li = document.createElement('li');
  const main = document.createElement('span');
  main.textContent = text;
  const sub = document.createElement('span');
  sub.className = 'muted';
  sub.textContent = detail;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'remove';
  btn.setAttribute('aria-label', `Remove ${text}`);
  btn.textContent = '×';
  btn.addEventListener('click', onRemove);
  li.append(main, sub, btn);
  if (onEdit) {
    li.classList.add('editable');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'edit-btn';
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', `Edit ${text}`);
    edit.addEventListener('click', () => onEdit(li));
    li.append(edit);
  }
  return li;
}

/** Swap a meal row for a small form to change its name, kcal and macros. */
function editMeal(li, index) {
  const m = getDay(state, date).meals[index];
  if (!m) return;
  const form = make('form', { className: 'meal-edit stack-form' });
  const field = (label, name, value, attrs = {}) => {
    const l = make('label', {}, label);
    const input = make('input', { name, value: value ?? '', ...attrs });
    l.append(input);
    return l;
  };
  const numAttrs = { type: 'number', inputMode: 'decimal', min: '0', step: '0.1' };
  const grid = make('div', { className: 'grid4' });
  grid.append(
    field('kcal', 'kcal', m.kcal, { ...numAttrs, step: '1', placeholder: 'auto' }),
    field('Protein g', 'protein', m.protein, numAttrs),
    field('Carbs g', 'carbs', m.carbs, numAttrs),
    field('Fat g', 'fat', m.fat, numAttrs),
  );
  const buttons = make('div', { className: 'edit-actions' });
  const cancel = make('button', { type: 'button', className: 'secondary' }, 'Cancel');
  cancel.addEventListener('click', () => render());
  buttons.append(make('button', { type: 'submit' }, 'Save'), cancel);
  const status = make('span', { className: 'small muted' });
  status.setAttribute('role', 'status');
  const recalc = make('button', { type: 'button', className: 'secondary' }, 'Recalculate');
  recalc.addEventListener('click', () => fillMacros(form, status));
  const calcRow = make('div', { className: 'calc-row' });
  calcRow.append(recalc, status);
  form.append(field('Meal (with amount)', 'name', m.name, { required: true }), calcRow, grid, buttons);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = formValues(form);
    commit(
      updateDay(state, date, (d) => {
        d.meals[index] = {
          ...d.meals[index],
          name: String(v.name).trim().slice(0, 120) || d.meals[index].name,
          kcal: numOrNull(v.kcal),
          protein: numOrNull(v.protein) ?? 0,
          carbs: numOrNull(v.carbs) ?? 0,
          fat: numOrNull(v.fat) ?? 0,
        };
        return d;
      }),
    );
  });
  li.replaceChildren(form);
  li.classList.add('editing');
  form.elements.kcal.focus();
}

function removeAt(key, index) {
  commit(
    updateDay(state, date, (d) => {
      d[key].splice(index, 1);
      return d;
    }),
  );
}

const RING_C = 2 * Math.PI * 52;

function setBar(id, value, target) {
  const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  $(id).style.width = `${pct}%`;
}

function renderSummary(day, s) {
  $('#s-intake').textContent = fmt(s.intake);
  $('#s-burn').textContent = fmt(s.burn);
  const bal = $('#s-balance');
  bal.textContent = signed(s.balance);
  bal.className = s.balance >= 0 ? 'pos' : 'neg';

  // Ring: how much of today's target has been eaten.
  const pct = s.target > 0 ? Math.min(1, s.intake / s.target) : 0;
  const ring = $('#ring-fg');
  ring.style.strokeDasharray = `${RING_C}`;
  ring.style.strokeDashoffset = `${RING_C * (1 - pct)}`;
  const state_ = s.vsTarget > 150 ? 'over' : s.vsTarget >= -150 && day.meals.length ? 'hit' : 'under';
  $('#ring').dataset.state = state_;
  if (s.vsTarget <= 0) {
    $('#ring-num').textContent = fmt(-s.vsTarget);
    $('#ring-label').textContent = 'kcal left';
  } else {
    $('#ring-num').textContent = `+${fmt(s.vsTarget)}`;
    $('#ring-label').textContent = 'kcal over';
  }

  $('#s-target').textContent = `${fmt(s.target)} kcal`;
  $('#s-protein').textContent = `${s.protein} / ${s.proteinTarget} g`;
  $('#s-carbs').textContent = `${s.carbs} / ${s.carbsTarget} g`;
  $('#s-fat').textContent = `${s.fat} / ${s.fatTarget} g`;
  setBar('#s-protein-bar', s.protein, s.proteinTarget);
  setBar('#s-carbs-bar', s.carbs, s.carbsTarget);
  setBar('#s-fat-bar', s.fat, s.fatTarget);

  $('#s-protein-msg').textContent =
    s.proteinGap > 0 ? `${s.proteinGap} g protein to go · tap for quick top-ups` : 'Protein target reached. Nice work!';
  $('#topups').classList.toggle('done', s.proteinGap === 0);
  $('#quick-adds').hidden = s.proteinGap === 0;
  $('#s-baseline').textContent = `${fmt(s.baseline)} kcal`;
  $('#s-exercise').textContent = `${fmt(s.exercise)} kcal`;
  $('#s-steps-kcal').textContent = `${fmt(s.steps)} kcal`;

  const msg = $('#s-target-msg');
  const trained = s.exercise > 0 || s.planned > 0;
  if (day.meals.length === 0) {
    msg.textContent = `Aim for about ${fmt(s.target)} kcal and ${s.proteinTarget} g protein today${trained ? ' (training day)' : ''}.`;
  } else if (s.vsTarget < -150) {
    msg.textContent = `${fmt(-s.vsTarget)} kcal to go to fuel muscle growth${trained ? ' after today’s training' : ''}.`;
  } else if (s.vsTarget <= 150) {
    msg.textContent = 'Right on target today. Lovely!';
  } else {
    msg.textContent = `${fmt(s.vsTarget)} kcal over target. A little over now and then is fine.`;
  }

  $('#meals-total').textContent = day.meals.length ? `${fmt(s.intake)} kcal` : '';
  $('#meals-empty').hidden = day.meals.length > 0;
  $('#move-total').textContent = s.exercise + s.steps ? `${fmt(s.exercise + s.steps)} kcal` : '';
  $('#steps-kcal').textContent = s.steps ? ` · ${fmt(s.steps)} kcal` : '';
}

function renderWeek() {
  const dates = lastNDates(date, 7);
  const r = summarizeRange(state.days, dates, state.profile);
  const tbody = $('#week-table tbody');
  tbody.replaceChildren(
    ...r.rows.map((row) => {
      const tr = document.createElement('tr');
      const logged = (state.days[row.date]?.meals ?? []).length > 0;
      const label = new Date(`${row.date}T12:00:00`).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
      });
      const cells = logged
        ? [label, fmt(row.intake), fmt(row.burn), signed(row.balance), `${row.protein} g`]
        : [label, '–', fmt(row.burn), '–', '–'];
      cells.forEach((c, i) => {
        const td = document.createElement('td');
        td.textContent = c;
        if (i === 3 && logged) td.className = row.balance >= 0 ? 'pos' : 'neg';
        tr.append(td);
      });
      if (row.date === date) tr.className = 'current';
      tr.addEventListener('click', () => {
        date = row.date;
        render();
      });
      return tr;
    }),
  );
  const chart = $('#week-chart');
  const logged = r.rows.filter((row) => (state.days[row.date]?.meals ?? []).length > 0);
  const maxAbs = Math.max(300, ...logged.map((row) => Math.abs(row.balance)));
  chart.replaceChildren(
    ...r.rows.map((row) => {
      const has = (state.days[row.date]?.meals ?? []).length > 0;
      const col = make('button', { type: 'button', className: `wcol${row.date === date ? ' current' : ''}` });
      const h = has ? Math.max(6, (Math.abs(row.balance) / maxAbs) * 100) : 0;
      const up = make('div', { className: 'wup' });
      const down = make('div', { className: 'wdown' });
      const barEl = make('div', { className: `wbar ${row.balance >= 0 ? 'pos' : 'neg'}` });
      barEl.style.height = `${h}%`;
      (row.balance >= 0 ? up : down).append(barEl);
      const val = make('span', { className: 'wval' }, has ? signed(row.balance) : '–');
      const day = make('span', { className: 'wday' }, new Date(`${row.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' }));
      col.append(val, up, down, day);
      col.setAttribute('aria-label', `${row.date}: ${has ? `${signed(row.balance)} kcal` : 'nothing logged'}`);
      col.addEventListener('click', () => {
        date = row.date;
        planDay = null;
        tennisMode = null;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      return col;
    }),
  );
  $('#week-summary').textContent = r.loggedDays
    ? `Average ${signed(r.avgBalance)} kcal a day over ${r.loggedDays} logged day${r.loggedDays > 1 ? 's' : ''} ` +
      `(≈ ${r.estWeightChangeKg > 0 ? '+' : ''}${r.estWeightChangeKg} kg) · protein ${r.avgProtein} g a day`
    : 'No meals logged in the last 7 days yet.';
}

// ---- body (InBody) ---------------------------------------------------------

function renderGoal() {
  $('#goal-text').textContent = GOAL_TEXT;
  const p = state.profile;
  const rest = summarizeDay({ meals: [], workouts: [] }, p);
  const train = summarizeDay({ meals: [], workouts: [{ activity: 'strength_session', minutes: 60 }] }, p);
  const tile = (label, value, note) => {
    const t = make('div', { className: 'goal-tile' });
    t.append(make('span', { className: 'stat-label' }, label), make('strong', {}, value), make('span', { className: 'small muted' }, note));
    return t;
  };
  $('#goal-targets').replaceChildren(
    tile('Training day', `${fmt(train.target)} kcal`, '60 min full body'),
    tile('Rest day', `${fmt(rest.target)} kcal`, `+${fmt(p.surplusKcal || 0)} kcal surplus`),
    tile('Protein', `${rest.proteinTarget} g`, 'every day'),
  );

  const goal = readGoal(p);
  const scans = sortScans(state.scans.map(normalizeScan));
  const f = $('#goal-form');
  for (const k of ['weightKg', 'bodyFatPct', 'smmKg']) {
    if (document.activeElement !== f.elements[k]) f.elements[k].value = goal[k] ?? '';
  }
  const rows = goalProgress(scans, goal);
  $('#goal-progress').replaceChildren(
    ...rows.map((r) => {
      const row = make('div', { className: `goal-row ${r.key}` });
      const head = make('div', { className: 'macro-head' });
      const now = r.now == null ? '–' : `${fmt1(r.now)} ${r.unit}`;
      const target = r.goal == null ? 'no goal set' : `goal ${fmt1(r.goal)} ${r.unit}`;
      head.append(make('strong', {}, r.label), make('span', {}, `${now} · ${target}`));
      const bar = make('div', { className: 'bar' });
      const fill = make('div');
      fill.style.width = `${Math.round((r.pct ?? 0) * 100)}%`;
      bar.append(fill);
      let note = '';
      if (r.left === 0) note = 'Goal reached. Hold it there.';
      else if (r.left != null) note = `${fmt1(r.left)} ${r.unit} to go${r.key === 'bodyFatPct' ? ' (down)' : r.key === 'smmKg' ? ' (up)' : ''}.`;
      else if (r.now != null) note = 'Set a goal number below to track this.';
      row.append(head, bar, make('p', { className: 'small muted' }, note));
      return row;
    }),
  );
  const a = assessProgress(scans.at(-2), scans.at(-1));
  $('#goal-status').textContent = !scans.length
    ? 'Add an InBody scan to see progress.'
    : a
    ? `Latest change: ${a.message}`
    : `Based on your scan of ${scans.at(-1).date}. Rescan every 4 to 6 weeks to see the trend.`;
  $('#goal-adder').open = $('#goal-adder').open || (goal.weightKg == null && goal.bodyFatPct == null && goal.smmKg == null);
}

function renderBody() {
  const scans = sortScans(state.scans.map(normalizeScan));
  const latest = scans.at(-1);
  const prev = scans.at(-2);

  const progress = $('#progress');
  const a = assessProgress(prev, latest);
  progress.replaceChildren();
  progress.className = `progress ${a?.status ?? 'none'}`;
  if (!latest) {
    progress.textContent = 'Add your InBody scans below to track muscle and fat over time.';
  } else if (!a) {
    progress.textContent = 'One scan saved. Add the next one (every 4–6 weeks) to see progress.';
  } else {
    const head = document.createElement('strong');
    const d = a.delta;
    const parts = [];
    if (d.smmKg !== null) parts.push(`muscle ${d.smmKg > 0 ? '+' : ''}${d.smmKg} kg`);
    if (d.fatMassKg !== null) parts.push(`fat ${d.fatMassKg > 0 ? '+' : ''}${d.fatMassKg} kg`);
    if (d.bodyFatPct !== null) parts.push(`body fat ${d.bodyFatPct > 0 ? '+' : ''}${d.bodyFatPct}%`);
    head.textContent = `Since ${prev.date}: ${parts.join(', ') || 'no comparable values'}.`;
    const msg = document.createElement('span');
    msg.textContent = ` ${a.message}`;
    progress.append(head, msg);
  }

  const tiles = [
    ['smmKg', 'Muscle', 'kg', 1],
    ['bodyFatPct', 'Body fat', '%', -1],
    ['weightKg', 'Weight', 'kg', 0],
    ['bmr', 'BMR', 'kcal', 0],
  ];
  $('#body-stats').replaceChildren(
    ...(latest
      ? tiles.map(([key, label, unit, good]) => {
          const t = make('div', { className: 'stat' });
          const v = latest[key];
          const d = prev && prev[key] != null && v != null ? Math.round((v - prev[key]) * 10) / 10 : null;
          t.append(make('span', { className: 'stat-label' }, label), make('span', { className: 'stat-value' }, v == null ? '–' : `${fmt1(v)}`));
          t.querySelector('.stat-value').append(make('small', {}, ` ${unit}`));
          if (d !== null && d !== 0) {
            const cls = good === 0 ? '' : d * good > 0 ? 'pos' : 'neg';
            t.append(make('span', { className: `stat-delta ${cls}` }, `${d > 0 ? '▲' : '▼'} ${Math.abs(d)} since last scan`));
          } else {
            t.append(make('span', { className: 'stat-delta muted' }, latest.date));
          }
          return t;
        })
      : []),
  );

  const charts = $('#charts');
  const series = [
    ['smmKg', 'Skeletal muscle mass', 'kg'],
    ['bodyFatPct', 'Percent body fat', '%'],
    ['weightKg', 'Weight', 'kg'],
  ];
  charts.replaceChildren(
    ...series
      .map(([key, label, unit]) => {
        const pts = scans.filter((sc) => sc[key] != null).map((sc) => ({ x: sc.date, y: sc[key] }));
        return pts.length >= 2 ? lineChart(pts, { title: label, unit }) : null;
      })
      .filter(Boolean),
  );

  $('#scan-table tbody').replaceChildren(
    ...[...scans].reverse().map((sc) => {
      const tr = document.createElement('tr');
      const show = (v) => (v == null ? '–' : String(v));
      [sc.date, show(sc.weightKg), show(sc.smmKg), show(sc.fatMassKg), show(sc.bodyFatPct), show(sc.bmr)].forEach((c) => {
        const td = document.createElement('td');
        td.textContent = c;
        tr.append(td);
      });
      const td = document.createElement('td');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'remove';
      btn.textContent = '×';
      btn.setAttribute('aria-label', `Delete scan ${sc.date}`);
      btn.addEventListener('click', () => {
        commit({ ...state, scans: state.scans.filter((x) => x.date !== sc.date) });
      });
      td.append(btn);
      tr.append(td);
      return tr;
    }),
  );
  $('#use-latest').hidden = !latest;
  const form = $('#scan-form');
  if (!form.elements.date.value) form.elements.date.value = localIso();
}

// ---- workout plan ----------------------------------------------------------

const TENNIS_PER_HOUR = ACTIVITIES.tennis.kcalPerHour;

/** Show tennis on the Workout tab: picked there, or chosen / planned / logged for the day. */
function isTennisMode() {
  if (tennisMode !== null) return tennisMode;
  if (PLAN.days[state.sessions[date]?.day]) return false;
  const day = getDay(state, date);
  if (day.workouts.some((w) => w.activity === 'tennis')) return true;
  return dayPlan().type === 'tennis';
}

function renderTennis() {
  const logged = getDay(state, date).workouts.find((w) => w.activity === 'tennis');
  const input = $('#tennis-minutes');
  if (document.activeElement !== input && logged && input.dataset.for !== date) input.value = logged.minutes;
  input.dataset.for = date;
  updateTennisEstimate(logged);
  $('#save-tennis').textContent = logged ? 'Update tennis time' : 'Save tennis and add to daily log';
}

function updateTennisEstimate(logged = getDay(state, date).workouts.find((w) => w.activity === 'tennis')) {
  const minutes = Number($('#tennis-minutes').value) || 0;
  const kcal = workoutKcal({ activity: 'tennis', minutes }, state.profile.weightKg);
  $('#tennis-estimate').textContent = minutes > 0
    ? `${minutes} min of tennis ≈ ${fmt(kcal)} kcal burned.${logged ? ` Logged now: ${logged.minutes} min, ${fmt(workoutKcal(logged, state.profile.weightKg))} kcal.` : ''}`
    : 'Enter the minutes you played.';
}

function currentPlanDay() {
  const savedDay = state.sessions[date]?.day;
  return (
    (PLAN.days[savedDay] ? savedDay : null) ??
    planDay ??
    scheduledSession(weekdayOf(date)) ??
    nextPlanDay(Object.fromEntries(Object.entries(state.sessions).filter(([d]) => d < date)))
  );
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** What was actually done on a date, or null if nothing was logged. */
function doneOn(iso) {
  const sess = state.sessions[iso];
  const day = state.days[iso];
  const workouts = day?.workouts ?? [];
  if (sess) {
    const w = workouts.find((x) => x.fromPlan && x.activity === 'strength_session');
    return { label: PLAN.days[sess.day] ? `Session ${sess.day}` : sess.title || 'Workout', minutes: w?.minutes };
  }
  const t = workouts.find((x) => x.activity === 'tennis');
  if (t) return { label: 'Tennis', minutes: Number(t.minutes) || 60 };
  if (workouts.length) {
    const minutes = workouts.reduce((t, x) => t + (Number(x.minutes) || 0), 0);
    return { label: 'Workout', minutes };
  }
  return null;
}

function renderWeekPlan() {
  const today = weekdayOf(date);
  const monday = shiftIso(date, -((today + 6) % 7));
  $('#week-plan').replaceChildren(
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
      const iso = shiftIso(monday, i);
      const wd = weekdayOf(iso);
      const w = PLAN.week[wd];
      const done = doneOn(iso);
      const pick = state.days[iso]?.dayType;
      const kind = done ? 'done' : pick === 'rest' ? 'rest' : pick === 'train' ? 'lift' : pick === 'tennis' ? 'tennis' : w.session ? 'lift' : w.tennis ? 'tennis' : 'rest';
      const what = done
        ? `✓ ${done.label}`
        : pick === 'rest'
        ? 'Rest'
        : pick === 'train'
        ? 'Full body'
        : pick === 'tennis'
        ? 'Tennis'
        : w.session
        ? `Session ${w.session}`
        : w.tennis
        ? 'Tennis'
        : 'Rest';
      const li = make('li', { className: `wk ${kind}${iso === date ? ' today' : ''}` });
      li.append(make('span', { className: 'wk-day' }, WEEKDAYS[wd]), make('span', { className: 'wk-what' }, what));
      li.title = done ? `Done: ${done.label}` : w.note;
      return li;
    }),
  );
  const done = doneOn(date);
  $('#week-note').textContent = done
    ? `Training day: ${done.label}${done.minutes ? `, ${done.minutes} min` : ''}. Your calorie target includes it.`
    : state.days[date]?.dayType === 'rest'
    ? 'Rest day today (your choice). Walk 7,000 to 10,000 steps.'
    : state.days[date]?.dayType === 'tennis'
    ? 'Tennis day today (your choice). Log the lesson on the Today tab when you’re done.'
    : state.days[date]?.dayType === 'train'
    ? 'Full body day today (your choice). Pick a routine below.'
    : `Planned: ${PLAN.week[today].note}`;
}

/** The exercises of a session, with the person's chosen swaps applied. */
function chosenExercises(key) {
  const saved = state.sessions[date];
  const choices = { ...state.planChoices, ...(saved?.day === key ? saved.choices : {}) };
  return PLAN.days[key].exercises.map((slot) => ({ slot, ex: chooseOption(slot, choices[slot.id]) }));
}

function chosenFinisher() {
  const saved = PLAN.days[state.sessions[date]?.day] ? state.sessions[date] : null;
  if (saved && 'finisher' in saved) return saved.finisher ? findFinisher(saved.finisher) : null;
  const id = state.planChoices.finisher;
  return id === 'none' ? null : findFinisher(id ?? PLAN.finishers[0].id);
}

const restLabel = (secs) => (secs >= 60 ? formatClock(secs) : `${secs}s`);
const prescription = (ex) =>
  `${ex.sets} sets × ${ex.repMin}–${ex.repMax}${ex.unit === 'sec' ? ' s' : ' reps'} · rest ${restLabel(ex.rest)}`;

function make(tag, props = {}, text) {
  const n = document.createElement(tag);
  Object.assign(n, props);
  if (text !== undefined) n.textContent = text;
  return n;
}

function renderPlan() {
  $('#plan-name').textContent = PLAN.name;
  $('#plan-notes').replaceChildren(...PLAN.notes.map((n) => make('li', {}, n)));
  const focus = weeklySetsByFocus();
  $('#plan-focus').textContent = `Weekly working sets: glutes ${focus.glutes}, shoulders ${focus.shoulders}.`;

  renderWeekPlan();
  const logged = state.sessions[date];
  const free = logged && !PLAN.days[logged.day];
  $('#free-session').hidden = !free;
  if (free) renderFreeSession(logged);
  // The routine form only shows a session saved from it, not a logged one.
  const saved = free ? null : logged;
  const key = currentPlanDay();
  const day = PLAN.days[key];
  const tennis = isTennisMode();
  $('#tennis-parts').hidden = !tennis;
  $('#lift-parts').hidden = tennis;
  if (tennis) renderTennis();
  const tennisBtn = make('button', { type: 'button', className: 'routine tennis-choice' });
  tennisBtn.setAttribute('aria-pressed', String(tennis));
  tennisBtn.append(
    make('strong', {}, 'Tennis'),
    make('span', { className: 'small' }, `Lesson or match · ~${TENNIS_PER_HOUR} kcal/hr`),
    make('span', { className: 'small muted routine-ex' }, 'Enter how long you played'),
  );
  tennisBtn.addEventListener('click', () => {
    tennisMode = true;
    render();
    $('#tennis-parts').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#day-picker').replaceChildren(
    tennisBtn,
    ...ROUTINES.map((k) => {
      const r = PLAN.days[k];
      const b = make('button', { type: 'button', className: 'routine' });
      b.setAttribute('aria-pressed', String(!tennis && k === key));
      const mins = estimateSessionMinutes(r.exercises);
      b.append(
        make('strong', {}, r.short),
        make('span', { className: 'small' }, `${r.exercises.length} exercises · ~${mins} min`),
        make('span', { className: 'small muted routine-ex' }, r.exercises.map((e) => e.name.replace(/ \(.*\)/, '')).join(', ')),
      );
      b.addEventListener('click', () => {
        if (saved && saved.day !== k) {
          $('#session-msg').textContent = 'This date already has a saved routine. Clear it to switch.';
          return;
        }
        planDay = k;
        tennisMode = false;
        render();
        $('#session-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return b;
    }),
  );
  $('#session-title').textContent = day.title + (saved ? ` · saved, volume ${fmt(sessionVolume(saved))} kg` : '');

  $('#exercises').replaceChildren(
    ...chosenExercises(key).map(({ slot, ex }) => {
      const wrap = make('div', { className: 'exercise' });
      wrap.dataset.id = ex.id;

      const h = make('div', { className: 'ex-head' });
      h.append(make('strong', {}, ex.name));
      if (ex.focus) h.append(make('span', { className: `tag ${ex.focus}` }, ex.focus));

      const presc = make('div', { className: 'presc' });
      presc.append(make('span', {}, prescription(ex)));
      const restBtn = make('button', { type: 'button', className: 'timer-btn' }, `⏱ Rest ${restLabel(ex.rest)}`);
      restBtn.setAttribute('aria-label', `Start ${ex.rest} second rest timer`);
      restBtn.addEventListener('click', () => startTimer(restPhases(ex.rest), `Rest · ${ex.name}`));
      presc.append(restBtn);

      const swap = make('select', { className: 'swap' });
      swap.setAttribute('aria-label', `Options for ${slot.name}`);
      for (const o of exerciseOptions(slot)) {
        const opt = new Option(`${o.name} · ${o.sets}×${o.repMin}–${o.repMax}${o.unit === 'sec' ? 's' : ''}, rest ${restLabel(o.rest)}`, o.id);
        opt.selected = o.id === ex.id;
        swap.append(opt);
      }
      swap.disabled = Boolean(saved);
      swap.addEventListener('change', () => {
        commit({ ...state, planChoices: { ...state.planChoices, [slot.id]: swap.value } });
      });
      const swapLabel = make('label', { className: 'swap-label small muted' }, 'Option ');
      swapLabel.append(swap);

      const last = lastSetsFor(state.sessions, ex.id, date);
      const sug = suggestNext(ex, last);
      const tip = make('p', { className: 'muted small' });
      tip.textContent = last
        ? `Last (${last.date}): ${last.sets.map((st) => `${st.kg ? `${st.kg}kg×` : ''}${st.reps}`).join(', ')}. Next: ${
            sug.kg ? `${sug.kg} kg × ` : ''
          }${sug.reps}. ${sug.note}`
        : sug.note;

      const sets = make('div', { className: 'sets' });
      const savedSets = saved?.sets?.[ex.id] ?? [];
      const unit = ex.unit === 'sec' ? 's' : '';
      for (let i = 0; i < ex.sets; i++) {
        const row = make('div', { className: 'set' });
        const kg = make('input', { type: 'number', min: '0', step: '0.5', placeholder: sug.kg ? `${sug.kg} kg` : 'kg' });
        kg.setAttribute('aria-label', `${ex.name} set ${i + 1} kg`);
        kg.dataset.field = 'kg';
        kg.value = savedSets[i]?.kg ?? '';
        if (ex.unit === 'sec' || !ex.increment) kg.placeholder = ex.unit === 'sec' ? '' : 'kg (opt.)';
        if (ex.unit === 'sec') kg.hidden = true;
        const reps = make('input', { type: 'number', min: '0', step: '1', placeholder: `${sug.reps}${unit || ' reps'}` });
        reps.setAttribute('aria-label', `${ex.name} set ${i + 1} ${ex.unit === 'sec' ? 'seconds' : 'reps'}`);
        reps.dataset.field = 'reps';
        reps.value = savedSets[i]?.reps ?? '';
        row.append(make('span', { className: 'muted small' }, `Set ${i + 1}`), kg, reps);
        sets.append(row);
      }
      wrap.append(h, presc, swapLabel, tip, sets);
      return wrap;
    }),
  );

  // Interval finisher
  const fin = chosenFinisher();
  const finSel = $('#finisher');
  finSel.replaceChildren(
    ...PLAN.finishers.map((f) => new Option(`${f.name} · ${finisherMinutes(f)} min`, f.id)),
    new Option('No finisher today', 'none'),
  );
  finSel.value = fin?.id ?? 'none';
  finSel.disabled = Boolean(saved);
  $('#finisher-note').textContent = fin
    ? `${fin.note} About ${finisherKcal(fin, state.profile.weightKg)} kcal.`
    : 'Skipping intervals is fine. Steps count too.';
  $('#start-intervals').hidden = !fin;
  $('#finisher-done').checked = Boolean(saved?.finisherDone);
  $('#finisher-done-row').hidden = !fin;

  $('#clear-session').hidden = !saved;
  const mins = $('#session-minutes');
  if (document.activeElement !== mins) mins.value = saved?.minutes ?? '';
  updateSessionEstimate();
}

/** A workout that was logged as-is (for example from a message). */
function renderFreeSession(saved) {
  const workout = getDay(state, date).workouts.find((w) => w.fromPlan);
  $('#free-title').textContent = saved.title || 'Workout';
  $('#free-meta').textContent = `${workout ? `About ${workout.minutes} min · ${fmt(workout.kcal)} kcal · ` : ''}volume ${fmt(
    sessionVolume(saved),
  )} kg${saved.warmups ? ` · ${saved.warmups} warm-up sets not counted` : ''}`;
  $('#free-list').replaceChildren(
    ...Object.entries(saved.sets).map(([id, sets]) => {
      const li = make('li');
      li.append(
        make('strong', {}, saved.names?.[id] ?? findExercise(id)?.name ?? id),
        make('span', { className: 'muted small' }, sets.map((st) => `${st.kg ? `${st.kg} kg` : 'body weight'} × ${st.reps}`).join(' · ')),
      );
      return li;
    }),
  );
  if (document.activeElement !== $('#free-minutes')) $('#free-minutes').value = workout?.minutes ?? '';
  $('#free-note').textContent = saved.note ? `“${saved.note}”` : '';
  $('#free-note').hidden = !saved.note;
}

function readSessionInputs() {
  const sets = {};
  for (const wrap of document.querySelectorAll('#exercises .exercise')) {
    const rows = [...wrap.querySelectorAll('.set')].map((row) => ({
      kg: Number(row.querySelector('[data-field=kg]').value) || 0,
      reps: Number(row.querySelector('[data-field=reps]').value) || 0,
    }));
    const done = rows.filter((r) => r.reps > 0);
    if (done.length) sets[wrap.dataset.id] = done;
  }
  return sets;
}

/** Time and calories for the session, from what is logged so far (or the plan). */
function sessionEstimate() {
  const key = currentPlanDay();
  const exs = chosenExercises(key).map((c) => c.ex);
  const logged = readSessionInputs();
  const anyLogged = Object.keys(logged).length > 0;
  const actual = Number($('#session-minutes').value) || 0;
  const minutes = actual > 0 ? Math.round(actual) : estimateSessionMinutes(exs, anyLogged ? logged : null);
  const kcal = strengthKcal(minutes, state.profile.weightKg);
  const fin = chosenFinisher();
  const finDone = $('#finisher-done').checked;
  const countFin = fin && (finDone || (!anyLogged && !actual));
  const finKcal = countFin ? finisherKcal(fin, state.profile.weightKg) : 0;
  const finMin = countFin ? finisherMinutes(fin) : 0;
  return { key, minutes, kcal, fin, finDone, finKcal, finMin, anyLogged, logged, actual };
}

function updateSessionEstimate() {
  const e = sessionEstimate();
  $('#session-estimate').textContent = e.actual
    ? `${e.minutes + e.finMin} min: ${fmt(e.kcal + e.finKcal)} kcal burned.`
    : e.anyLogged
    ? `So far: about ${e.minutes + e.finMin} min and ${fmt(e.kcal + e.finKcal)} kcal burned (worked out from your sets, reps and rest).`
    : `Planned: about ${e.minutes + e.finMin} min and ${fmt(e.kcal + e.finKcal)} kcal burned${e.fin ? ', including the finisher' : ''}.`;
}

// ---- timer -------------------------------------------------------------------

let timer = null;

function beep(freq = 880) {
  try {
    const ctx = (beep.ctx ??= new AudioContext());
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.3);
  } catch {
    // sound not available
  }
  try {
    navigator.vibrate?.(200);
  } catch {
    // vibration not available
  }
}

function startTimer(phases, label) {
  stopTimer();
  beep.ctx?.resume?.();
  timer = { phases, label, start: Date.now(), lastIndex: 0 };
  $('#timer').hidden = false;
  tickTimer();
  timer.id = setInterval(tickTimer, 250);
}

function stopTimer() {
  if (timer) clearInterval(timer.id);
  timer = null;
  $('#timer').hidden = true;
}

function tickTimer() {
  if (!timer) return;
  const at = phaseAt(timer.phases, (Date.now() - timer.start) / 1000);
  if (!at) {
    beep(660);
    $('#timer-phase').textContent = 'Done!';
    $('#timer-clock').textContent = '0:00';
    clearInterval(timer.id);
    setTimeout(() => timer?.phases && stopTimer(), 2500);
    return;
  }
  if (at.index !== timer.lastIndex) {
    beep(at.type === 'work' ? 1040 : 700);
    timer.lastIndex = at.index;
  }
  const bar = $('#timer');
  bar.dataset.type = at.type;
  $('#timer-label').textContent = timer.label;
  $('#timer-phase').textContent =
    at.rounds > 1 ? `${at.type === 'work' ? 'Work' : 'Rest'} · round ${at.round} of ${at.rounds}` : at.type === 'work' ? 'Work' : 'Rest';
  $('#timer-clock').textContent = formatClock(at.remaining);
}

function renderProfile(s) {
  const form = $('#profile-form');
  for (const el of form.elements) {
    if (el.name && document.activeElement !== el) el.value = state.profile[el.name] ?? '';
  }
  const methods = {
    measured: 'your measured (InBody) BMR',
    'katch-mcardle': 'the Katch-McArdle formula from your body fat %',
    'mifflin-st-jeor': 'the Mifflin-St Jeor formula (add InBody BMR or body fat % for better accuracy)',
  };
  $('#bmr-note').textContent = `BMR ${fmt(s.bmr)} kcal, from ${methods[s.bmrMethod]}.`;
}

/** Today's training or rest status, and what a planned session would burn. */
function dayPlan(iso = date) {
  const day = getDay(state, iso);
  const w = PLAN.week[weekdayOf(iso)];
  const dt = dayType(day, w.tennis ? 'tennis' : Boolean(w.session));
  if (dt.type === 'rest' || dt.locked) return { ...dt, plannedKcal: 0, label: null, minutes: 0 };
  if (dt.type === 'tennis') {
    return { ...dt, plannedKcal: workoutKcal({ activity: 'tennis', minutes: 60 }, state.profile.weightKg), label: 'Tennis lesson', minutes: 60 };
  }
  const key = currentPlanDay();
  const minutes = estimateSessionMinutes(chosenExercises(key).map((c) => c.ex));
  return { ...dt, plannedKcal: strengthKcal(minutes, state.profile.weightKg), label: PLAN.days[key].title, minutes, key };
}

function renderDayType(dp, s) {
  for (const b of document.querySelectorAll('[data-daytype]')) {
    b.setAttribute('aria-pressed', String(b.dataset.daytype === dp.type));
    b.disabled = dp.locked;
  }
  const sub = $('#daytype-sub');
  const go = $('#daytype-go');
  go.hidden = dp.type !== 'train' || dp.locked;
  if (dp.locked) {
    sub.textContent = `You logged ${fmt(s.exercise)} kcal of training, so today counts as a training day.`;
  } else if (dp.type === 'tennis') {
    sub.textContent = `Tennis lesson, 1 hour: about ${fmt(dp.plannedKcal)} kcal on top of your resting burn is added to your target until you log it.`;
    go.hidden = true;
  } else if (dp.type === 'train') {
    sub.textContent = `${dp.label}, about ${dp.minutes} min. ${fmt(dp.plannedKcal)} kcal is added to your target until you log it.`;
    go.textContent = dp.key ? 'Open routine ›' : 'See plan ›';
  } else {
    sub.textContent = 'Rest day: no session planned. Walk 7,000 to 10,000 steps and keep protein up.';
  }
}

function render() {
  $('#date').value = date;
  const todayIso = localIso();
  const rel = date === todayIso ? 'Today' : date === shiftIso(todayIso, -1) ? 'Yesterday' : date === shiftIso(todayIso, 1) ? 'Tomorrow' : null;
  const pretty = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
  $('#date-label').textContent = rel ?? pretty;
  $('#date-sub').textContent = rel ? pretty : '';
  const day = getDay(state, date);
  const dp = dayPlan();
  const s = summarizeDay(day, state.profile, { plannedKcal: dp.plannedKcal });
  renderDayType(dp, s);

  $('#meal-list').replaceChildren(
    ...day.meals.map((m, i) => {
      const s2 = summarizeDay({ meals: [m] }, state.profile);
      return entryItem(
        m.name || 'Meal',
        `${fmt(s2.intake)} kcal · P ${Number(m.protein) || 0} · C ${Number(m.carbs) || 0} · F ${Number(m.fat) || 0}`,
        () => removeAt('meals', i),
        (li) => editMeal(li, i),
      );
    }),
  );

  $('#workout-list').replaceChildren(
    ...day.workouts.map((w, i) => {
      const s2 = summarizeDay({ workouts: [w] }, state.profile);
      return entryItem(
        w.label ?? ACTIVITIES[w.activity]?.label ?? w.activity,
        `${w.minutes} min · ${fmt(s2.exercise)} kcal`,
        () => removeAt('workouts', i),
      );
    }),
  );

  if (document.activeElement !== $('#steps')) $('#steps').value = day.steps || '';
  $('#day-note').textContent = day.note ?? '';
  $('#day-note').hidden = !day.note;

  // One-tap regular activities (tennis on Monday and Saturday).
  $('#recurring').replaceChildren(
    ...pendingRecurring(state.profile, day, date).map((r) => {
      const label = ACTIVITIES[r.activity]?.label ?? r.activity;
      const kcal = workoutKcal(r, state.profile.weightKg);
      const b = make('button', { type: 'button', className: 'recurring-btn' }, `✓ ${label} done · ${r.minutes} min · ${kcal} kcal`);
      b.addEventListener('click', () => {
        commit(
          updateDay(state, date, (d) => {
            d.workouts.push({ activity: r.activity, minutes: r.minutes, kcal: null, recurring: true });
            return d;
          }),
        );
      });
      return b;
    }),
  );

  // Live calorie estimate while typing a workout.
  updateWorkoutEstimate();

  renderSummary(day, s);
  renderWeek();
  renderProfile(s);
  renderBody();
  renderGoal();
  renderPlan();

  for (const el of document.querySelectorAll('[data-view]')) {
    el.hidden = !el.dataset.view.split(' ').includes(tab);
  }
  for (const b of document.querySelectorAll('[data-tab]')) {
    b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  }
  $('#today').hidden = date === localIso() || tab === 'body';
}

// ---- events --------------------------------------------------------------

$('#activity').replaceChildren(
  ...Object.entries(ACTIVITIES).map(([key, a]) => new Option(a.label, key)),
);

$('#quick-adds').replaceChildren(
  ...PROTEIN_QUICK_ADDS.map((food) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = `+ ${food.name} (${food.protein} g)`;
    b.addEventListener('click', () => {
      commit(
        updateDay(state, date, (d) => {
          d.meals.push({ ...food });
          return d;
        }),
      );
    });
    return b;
  }),
);

for (const b of document.querySelectorAll('[data-daytype]')) {
  b.addEventListener('click', () => {
    const pick = b.dataset.daytype;
    commit(
      updateDay(state, date, (d) => {
        d.dayType = pick;
        return d;
      }),
    );
  });
}

$('#tennis-quick').replaceChildren(
  ...[30, 45, 60, 90, 120].map((m) => {
    const b = make('button', { type: 'button', className: 'chip' }, `${m} min`);
    b.addEventListener('click', () => {
      $('#tennis-minutes').value = m;
      updateTennisEstimate();
    });
    return b;
  }),
);
$('#tennis-minutes').addEventListener('input', () => updateTennisEstimate());
$('#save-tennis').addEventListener('click', () => {
  const minutes = Math.round(Number($('#tennis-minutes').value) || 0);
  if (minutes < 5 || minutes > 300) {
    $('#tennis-msg').textContent = 'Enter between 5 and 300 minutes.';
    return;
  }
  commit(
    updateDay(state, date, (d) => {
      const i = d.workouts.findIndex((w) => w.activity === 'tennis');
      const entry = { activity: 'tennis', minutes, kcal: null, recurring: true };
      if (i >= 0) d.workouts[i] = { ...d.workouts[i], ...entry };
      else d.workouts.push(entry);
      if (d.dayType === 'rest') delete d.dayType;
      return d;
    }),
  );
  const kcal = workoutKcal({ activity: 'tennis', minutes }, state.profile.weightKg);
  $('#tennis-msg').textContent = `Saved: ${minutes} min of tennis, ${fmt(kcal)} kcal. It's in today's log and calorie target.`;
});

$('#daytype-go').addEventListener('click', () => {
  tab = 'plan';
  render();
  $('#session-title').scrollIntoView({ block: 'start' });
});

for (const b of document.querySelectorAll('[data-tab]')) {
  b.addEventListener('click', () => {
    tab = b.dataset.tab;
    render();
    window.scrollTo({ top: 0 });
  });
}

$('#scan-form').addEventListener('submit', (e) => {
  e.preventDefault();
  try {
    const scan = normalizeScan(formValues(e.target));
    const raw = {};
    for (const { key } of SCAN_FIELDS) if (scan[key] != null) raw[key] = scan[key];
    raw.date = scan.date;
    commit({ ...state, scans: sortScans([...state.scans, raw]) });
    e.target.reset();
    $('#scan-msg').textContent = `Scan for ${scan.date} saved.`;
  } catch (err) {
    $('#scan-msg').textContent = err.message;
  }
});

$('#use-latest').addEventListener('click', () => {
  const latest = sortScans(state.scans.map(normalizeScan)).at(-1);
  if (!latest) return;
  commit({ ...state, profile: { ...state.profile, ...profileFromScan(latest) } });
  $('#use-latest-msg').textContent = `Profile updated from your ${latest.date} scan.`;
});

$('#exercises').addEventListener('input', updateSessionEstimate);
$('#session-minutes').addEventListener('input', updateSessionEstimate);
$('#free-minutes').addEventListener('change', (e) => {
  const minutes = Math.round(Number(e.target.value) || 0);
  const saved = state.sessions[date];
  if (!saved || minutes <= 0) return;
  const withSession = { ...state, sessions: { ...state.sessions, [date]: { ...saved, minutes } } };
  commit(
    updateDay(withSession, date, (d) => {
      for (const w of d.workouts) {
        if (w.fromPlan && w.activity === 'strength_session') {
          w.minutes = minutes;
          w.kcal = strengthKcal(minutes, state.profile.weightKg);
        }
      }
      return d;
    }),
  );
});
$('#finisher-done').addEventListener('change', updateSessionEstimate);
$('#finisher').addEventListener('change', (e) => {
  commit({ ...state, planChoices: { ...state.planChoices, finisher: e.target.value } });
});
$('#start-intervals').addEventListener('click', () => {
  const fin = chosenFinisher();
  if (fin) startTimer(intervalPhases(fin), fin.name);
});
$('#timer-stop').addEventListener('click', stopTimer);

$('#finish-session').addEventListener('click', () => {
  const e = sessionEstimate();
  if (!e.anyLogged) {
    $('#session-msg').textContent = 'Enter reps for at least one set first.';
    return;
  }
  const choices = Object.fromEntries(chosenExercises(e.key).map(({ slot, ex }) => [slot.id, ex.id]));
  const session = {
    day: e.key,
    sets: e.logged,
    choices,
    finisher: e.fin?.id ?? null,
    finisherDone: e.finDone,
    ...(e.actual ? { minutes: e.minutes } : {}),
  };
  const withSession = { ...state, sessions: { ...state.sessions, [date]: session } };
  const next = updateDay(withSession, date, (d) => {
    d.workouts = d.workouts.filter((w) => !w.fromPlan);
    d.workouts.push({ activity: 'strength_session', minutes: e.minutes, kcal: e.kcal, fromPlan: true });
    if (e.fin && e.finDone) {
      d.workouts.push({ activity: 'intervals', minutes: e.finMin, kcal: e.finKcal, fromPlan: true, label: e.fin.name });
    }
    return d;
  });
  planDay = null;
  tennisMode = null;
  commit(next);
  $('#session-msg').textContent = `Session ${e.key} saved: about ${e.minutes + (e.finDone ? e.finMin : 0)} min and ${fmt(
    e.kcal + (e.finDone ? e.finKcal : 0),
  )} kcal, added to your daily log.`;
});

$('#clear-free').addEventListener('click', () => $('#clear-session').click());
$('#clear-session').addEventListener('click', () => {
  const { [date]: _removed, ...rest } = state.sessions;
  const next = updateDay({ ...state, sessions: rest }, date, (d) => {
    d.workouts = d.workouts.filter((w) => !w.fromPlan);
    return d;
  });
  commit(next);
  $('#session-msg').textContent = 'Session cleared.';
});

// ---- food estimates (asks Claude through the page's `sample` capability) ----

let samplerP = null;
function sampler() {
  samplerP ??= (window.claude?.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null));
  return samplerP;
}

/** Estimate kcal and macros for a typed food. Resolves an estimate, or throws with a message to show. */
async function estimateFood(text) {
  const sample = await sampler();
  if (!sample) throw new Error('Auto-calculate isn’t available here. Type the numbers instead.');
  let value;
  try {
    value = await sample.json(foodPrompt(text), { modelTier: 'default' });
  } catch (err) {
    if (err?.code === 'not_granted') throw new Error('Allow Claude to estimate food to use auto-calculate.');
    if (err?.code === 'rate_limited') throw new Error('Too many estimates just now. Try again in a minute.');
    throw new Error('Couldn’t estimate that. Try again, or type the numbers.');
  }
  const est = readEstimate(value);
  if (!est) throw new Error('That doesn’t look like a food. Add what and how much.');
  return est;
}

/** Fill a form's kcal / protein / carbs / fat fields from the food it names. */
function fillMacros(form, status) {
  const p = fillMacrosNow(form, status);
  form._pending = p;
  p.finally(() => { if (form._pending === p) form._pending = null; });
  return p;
}

async function fillMacrosNow(form, status) {
  const text = form.elements.name.value.trim();
  if (text.length < 2) return null;
  const asked = text;
  form.dataset.estimating = asked;
  status.textContent = 'Calculating…';
  try {
    const est = await estimateFood(asked);
    if (form.dataset.estimating !== asked || form.elements.name.value.trim() !== asked) return null; // text changed meanwhile
    for (const k of ['kcal', 'protein', 'carbs', 'fat']) form.elements[k].value = est[k];
    form.dataset.estimatedFor = asked;
    status.textContent = `≈ ${est.kcal} kcal${est.note ? ` · ${est.note}` : ''}. Change any number if it’s off.`;
    return est;
  } catch (err) {
    status.textContent = err.message;
    return null;
  } finally {
    if (form.dataset.estimating === asked) delete form.dataset.estimating;
  }
}

const mealForm = $('#meal-form');
const noNumbers = (f) => ['kcal', 'protein', 'carbs', 'fat'].every((k) => f.elements[k].value === '');
$('#meal-calc').addEventListener('click', () => fillMacros(mealForm, $('#meal-est')));
// Fills in as soon as she finishes typing the food (leaves the field or presses Enter).
mealForm.elements.name.addEventListener('change', () => {
  const t = mealForm.elements.name.value.trim();
  if (t && t !== mealForm.dataset.estimatedFor && (noNumbers(mealForm) || mealForm.dataset.estimatedFor)) fillMacros(mealForm, $('#meal-est'));
});
mealForm.elements.name.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && noNumbers(mealForm)) {
    e.preventDefault();
    fillMacros(mealForm, $('#meal-est'));
  }
});

$('#meal-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  // No numbers yet: estimate first so a meal is never saved as 0 kcal.
  if (e.target._pending) await e.target._pending;
  if (noNumbers(e.target)) {
    const est = await fillMacros(e.target, $('#meal-est'));
    if (!est) return;
  }
  const v = formValues(e.target);
  commit(
    updateDay(state, date, (d) => {
      d.meals.push({
        name: v.name,
        kcal: numOrNull(v.kcal),
        protein: numOrNull(v.protein) ?? 0,
        carbs: numOrNull(v.carbs) ?? 0,
        fat: numOrNull(v.fat) ?? 0,
      });
      return d;
    }),
  );
  e.target.reset();
  delete e.target.dataset.estimatedFor;
  $('#meal-est').textContent = 'Added.';
  e.target.elements.name.focus();
});

function updateWorkoutEstimate() {
  const f = $('#workout-form');
  const minutes = Number(f.elements.minutes.value) || 0;
  const watch = f.elements.kcal.value;
  const est = workoutKcal({ activity: f.elements.activity.value, minutes, kcal: watch === '' ? null : watch }, state.profile.weightKg);
  $('#workout-estimate').textContent = minutes > 0 ? `≈ ${est} kcal burned${watch === '' ? ' (calculated for you)' : ' (from your watch)'}` : 'Calories are calculated for you from the activity, minutes and your weight.';
}
$('#workout-form').addEventListener('input', updateWorkoutEstimate);

$('#workout-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = formValues(e.target);
  commit(
    updateDay(state, date, (d) => {
      d.workouts.push({ activity: v.activity, minutes: Number(v.minutes), kcal: numOrNull(v.kcal) });
      return d;
    }),
  );
  e.target.elements.minutes.value = '';
  e.target.elements.kcal.value = '';
});

$('#steps').addEventListener('change', (e) => {
  const steps = Math.max(0, Number(e.target.value) || 0);
  commit(
    updateDay(state, date, (d) => {
      d.steps = steps;
      return d;
    }),
  );
});

$('#goal-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = formValues(e.target);
  commit({ ...state, profile: { ...state.profile, goal: { weightKg: numOrNull(v.weightKg), bodyFatPct: numOrNull(v.bodyFatPct), smmKg: numOrNull(v.smmKg) } } });
  $('#goal-adder').open = false;
  $('#goal-status').textContent = 'Goal saved.';
});

$('#profile-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = formValues(e.target);
  commit({
    ...state,
    profile: {
      ...state.profile,
      sex: v.sex,
      age: Number(v.age),
      heightCm: Number(v.heightCm),
      weightKg: Number(v.weightKg),
      bodyFatPct: numOrNull(v.bodyFatPct),
      measuredBmr: numOrNull(v.measuredBmr),
      surplusKcal: numOrNull(v.surplusKcal) ?? 0,
      proteinPerKg: numOrNull(v.proteinPerKg) ?? 0,
      fatPerKg: numOrNull(v.fatPerKg) ?? 0,
    },
  });
});

$('#date').addEventListener('change', (e) => {
  if (e.target.value) {
    planDay = null;
    tennisMode = null;
    date = e.target.value;
    render();
  }
});
$('#prev-day').addEventListener('click', () => {
  planDay = null;
  tennisMode = null;
  date = shiftIso(date, -1);
  render();
});
$('#next-day').addEventListener('click', () => {
  planDay = null;
  tennisMode = null;
  date = shiftIso(date, 1);
  render();
});
$('#today').addEventListener('click', () => {
  planDay = null;
  tennisMode = null;
  date = localIso();
  render();
});

function showToast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => (t.hidden = true), 6000);
}

function setSyncStatus(text) {
  $('#sync-status').textContent = text;
  $('#sync-dot').hidden = !/^Saved/.test(text);
}

$('#export').addEventListener('click', async () => {
  const json = JSON.stringify(state, null, 2);
  const filename = `me-log-${localIso()}.json`;
  const downloads = await artifactDownloads();
  if (downloads) {
    try {
      await downloads.save({ filename, data: json });
      $('#data-msg').textContent = 'Backup saved.';
    } catch (err) {
      $('#data-msg').textContent = err?.code === 'declined' ? 'Backup cancelled.' : 'Could not save the backup here.';
    }
    return;
  }
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
});

$('#import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    commit(normalizeState(JSON.parse(await file.text())));
    $('#data-msg').textContent = 'Backup imported.';
  } catch (err) {
    $('#data-msg').textContent = `Could not import: ${err.message}`;
  }
  e.target.value = '';
});

render();

// When running as a Claude artifact, keep the log in the person's Claude
// account so it follows them between devices.
connectCloud().then(async (cloud) => {
  if (!cloud) return;
  try {
    // If something was entered while loading, this browser's copy is newest.
    const remote = edited ? null : await cloud.load();
    const { state: chosen, upload } = edited
      ? { state, upload: true }
      : reconcile(state, remote ? normalizeState(remote) : null);
    cloudSaver = createSaver(cloud.save, (status) => {
      if (status === 'saving') setSyncStatus('Saving to your Claude account…');
      else if (status === 'saved') setSyncStatus('Saved to your Claude account. It follows you to any device.');
      else setSyncStatus('Could not save to your Claude account just now. Your entries are kept in this browser.');
    });
    state = chosen;
    saveState(storage, state);
    render();
    if (upload) cloudSaver.save(state);
    else setSyncStatus('Saved to your Claude account. It follows you to any device.');

    // Meals Claude estimated from photos arrive in an inbox; merge them in.
    cloud.watchInbox(async (entries) => {
      const r = applyInbox(state, entries);
      if (r.added.length) {
        commit(r.state);
        const meals = r.added.filter((m) => m.type === 'meal');
        const other = r.added.filter((m) => m.type !== 'meal').map((m) => m.name);
        const parts = [];
        if (meals.length) parts.push(`${meals.length === 1 ? 'a meal' : `${meals.length} meals`} (${meals.map((m) => m.name).join(', ')})`);
        if (other.length) parts.push(other.join(' and '));
        showToast(`Claude added ${parts.join(' and ')}`);
      }
      if (r.done.length) {
        try {
          await cloudSaver.save(state);
          await cloud.clearInbox(r.done);
        } catch {
          // Left in the inbox; merging again is harmless (deduplicated).
        }
      }
    });
  } catch {
    setSyncStatus('Could not reach your Claude account. Entries are kept in this browser for now.');
  }
});
