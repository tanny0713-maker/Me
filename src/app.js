import { ACTIVITIES, PROTEIN_QUICK_ADDS, summarizeDay, summarizeRange, lastNDates } from './calc.js';
import { loadState, saveState, getDay, updateDay, normalizeState } from './store.js';
import { SCAN_FIELDS, normalizeScan, sortScans, assessProgress, profileFromScan } from './inbody.js';
import { PLAN, DAY_ORDER, nextPlanDay, lastSetsFor, suggestNext, sessionVolume, weeklySetsByFocus } from './plan.js';
import { lineChart } from './chart.js';
import { connectCloud, reconcile, createSaver, artifactDownloads, applyInbox } from './sync.js';

const $ = (sel) => document.querySelector(sel);
const fmt = (n) => Math.round(n).toLocaleString();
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

function entryItem(text, detail, onRemove) {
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
  return li;
}

function removeAt(key, index) {
  commit(
    updateDay(state, date, (d) => {
      d[key].splice(index, 1);
      return d;
    }),
  );
}

function renderSummary(day, s) {
  $('#s-intake').textContent = fmt(s.intake);
  $('#s-burn').textContent = fmt(s.burn);
  const bal = $('#s-balance');
  bal.textContent = signed(s.balance);
  bal.className = s.balance >= 0 ? 'pos' : 'neg';

  $('#s-target').textContent = `${fmt(s.target)} kcal`;
  $('#s-carbs').textContent = `${s.carbs} / ${s.carbsTarget} g`;
  $('#s-fat').textContent = `${s.fat} g (min ${s.fatTarget} g)`;
  $('#s-protein').textContent = `${s.protein} / ${s.proteinTarget} g`;
  const pPct = s.proteinTarget > 0 ? Math.min(100, (s.protein / s.proteinTarget) * 100) : 100;
  $('#s-protein-bar').style.width = `${pPct}%`;
  $('#s-protein-msg').textContent =
    s.proteinGap > 0
      ? `${s.proteinGap} g protein to go. Muscle needs it to grow, so add one of these:`
      : 'Protein target reached. Nice work!';
  $('#quick-adds').hidden = s.proteinGap === 0;
  $('#s-baseline').textContent = `${fmt(s.baseline)} kcal`;
  $('#s-exercise').textContent = `${fmt(s.exercise)} kcal`;
  $('#s-steps-kcal').textContent = `${fmt(s.steps)} kcal`;

  const pct = s.target > 0 ? Math.min(100, (s.intake / s.target) * 100) : 0;
  const bar = $('#s-bar');
  bar.style.width = `${pct}%`;
  bar.className = s.vsTarget > 150 ? 'over' : '';

  const msg = $('#s-target-msg');
  if (day.meals.length === 0) {
    msg.textContent = `Aim for about ${fmt(s.target)} kcal and ${s.proteinTarget} g protein today.`;
  } else if (s.vsTarget < 0) {
    msg.textContent = `${fmt(-s.vsTarget)} kcal left to reach today's lean-gain target.`;
  } else {
    msg.textContent = `${fmt(s.vsTarget)} kcal over today's target.`;
  }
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
  $('#week-summary').textContent = r.loggedDays
    ? `${r.loggedDays} day(s) logged · average ${signed(r.avgBalance)} kcal/day · ` +
      `net ${signed(r.totalBalance)} kcal (≈ ${r.estWeightChangeKg > 0 ? '+' : ''}${r.estWeightChangeKg} kg) · ` +
      `average protein ${r.avgProtein} g`
    : 'No meals logged in the last 7 days yet.';
}

// ---- body (InBody) ---------------------------------------------------------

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

function currentPlanDay() {
  return state.sessions[date]?.day ?? planDay ?? nextPlanDay(
    Object.fromEntries(Object.entries(state.sessions).filter(([d]) => d < date)),
  );
}

function renderPlan() {
  $('#plan-name').textContent = PLAN.name;
  $('#plan-notes').replaceChildren(
    ...PLAN.notes.map((n) => {
      const li = document.createElement('li');
      li.textContent = n;
      return li;
    }),
  );
  const focus = weeklySetsByFocus();
  $('#plan-focus').textContent = `Weekly working sets: glutes ${focus.glutes}, shoulders ${focus.shoulders}.`;

  const key = currentPlanDay();
  const day = PLAN.days[key];
  $('#day-picker').replaceChildren(
    ...DAY_ORDER.map((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = k;
      b.setAttribute('aria-pressed', String(k === key));
      b.addEventListener('click', () => {
        planDay = k;
        if (state.sessions[date] && state.sessions[date].day !== k) {
          $('#session-msg').textContent = 'This date already has a saved session. Clear it to switch.';
        }
        render();
      });
      return b;
    }),
  );
  const saved = state.sessions[date];
  $('#session-title').textContent = `${day.title} · about ${day.minutes} min${
    saved ? ` · saved, volume ${fmt(sessionVolume(saved))} kg` : ''
  }`;

  $('#exercises').replaceChildren(
    ...day.exercises.map((ex) => {
      const wrap = document.createElement('div');
      wrap.className = 'exercise';
      wrap.dataset.id = ex.id;
      const h = document.createElement('div');
      h.className = 'ex-head';
      const name = document.createElement('strong');
      name.textContent = ex.name;
      const meta = document.createElement('span');
      meta.className = 'muted small';
      const unit = ex.unit === 'sec' ? 's' : '';
      meta.textContent = `${ex.sets} × ${ex.repMin}–${ex.repMax}${unit} · rest ${ex.rest}s`;
      h.append(name);
      if (ex.focus) {
        const tag = document.createElement('span');
        tag.className = `tag ${ex.focus}`;
        tag.textContent = ex.focus;
        h.append(tag);
      }
      h.append(meta);

      const last = lastSetsFor(state.sessions, ex.id, date);
      const sug = suggestNext(ex, last);
      const tip = document.createElement('p');
      tip.className = 'muted small';
      tip.textContent = last
        ? `Last (${last.date}): ${last.sets.map((st) => `${st.kg ? `${st.kg}kg×` : ''}${st.reps}`).join(', ')}. Next: ${
            sug.kg ? `${sug.kg} kg × ` : ''
          }${sug.reps}. ${sug.note}`
        : sug.note;

      const sets = document.createElement('div');
      sets.className = 'sets';
      const savedSets = saved?.sets?.[ex.id] ?? [];
      for (let i = 0; i < ex.sets; i++) {
        const row = document.createElement('div');
        row.className = 'set';
        const lbl = document.createElement('span');
        lbl.className = 'muted small';
        lbl.textContent = `Set ${i + 1}`;
        const kg = document.createElement('input');
        kg.type = 'number';
        kg.min = '0';
        kg.step = '0.5';
        kg.placeholder = sug.kg ? `${sug.kg} kg` : 'kg';
        kg.setAttribute('aria-label', `${ex.name} set ${i + 1} kg`);
        kg.dataset.field = 'kg';
        kg.value = savedSets[i]?.kg ?? '';
        const reps = document.createElement('input');
        reps.type = 'number';
        reps.min = '0';
        reps.step = '1';
        reps.placeholder = `${sug.reps}${unit || ' reps'}`;
        reps.setAttribute('aria-label', `${ex.name} set ${i + 1} ${ex.unit === 'sec' ? 'seconds' : 'reps'}`);
        reps.dataset.field = 'reps';
        reps.value = savedSets[i]?.reps ?? '';
        if (ex.unit === 'sec') kg.hidden = true; // timed hold: no load
        row.append(lbl, kg, reps);
        sets.append(row);
      }
      wrap.append(h, tip, sets);
      return wrap;
    }),
  );
  $('#clear-session').hidden = !saved;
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

function render() {
  $('#date').value = date;
  const day = getDay(state, date);
  const s = summarizeDay(day, state.profile);

  $('#meal-list').replaceChildren(
    ...day.meals.map((m, i) => {
      const s2 = summarizeDay({ meals: [m] }, state.profile);
      return entryItem(
        m.name || 'Meal',
        `${fmt(s2.intake)} kcal · P ${Number(m.protein) || 0} · C ${Number(m.carbs) || 0} · F ${Number(m.fat) || 0}`,
        () => removeAt('meals', i),
      );
    }),
  );

  $('#workout-list').replaceChildren(
    ...day.workouts.map((w, i) => {
      const s2 = summarizeDay({ workouts: [w] }, state.profile);
      return entryItem(
        ACTIVITIES[w.activity]?.label ?? w.activity,
        `${w.minutes} min · ${fmt(s2.exercise)} kcal`,
        () => removeAt('workouts', i),
      );
    }),
  );

  if (document.activeElement !== $('#steps')) $('#steps').value = day.steps || '';

  renderSummary(day, s);
  renderWeek();
  renderProfile(s);
  renderBody();
  renderPlan();

  for (const el of document.querySelectorAll('[data-view]')) {
    el.hidden = !el.dataset.view.split(' ').includes(tab);
  }
  for (const b of document.querySelectorAll('[data-tab]')) {
    b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  }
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

for (const b of document.querySelectorAll('[data-tab]')) {
  b.addEventListener('click', () => {
    tab = b.dataset.tab;
    render();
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

$('#finish-session').addEventListener('click', () => {
  const key = currentPlanDay();
  const sets = readSessionInputs();
  if (Object.keys(sets).length === 0) {
    $('#session-msg').textContent = 'Enter reps for at least one set first.';
    return;
  }
  const withSession = { ...state, sessions: { ...state.sessions, [date]: { day: key, sets } } };
  const next = updateDay(withSession, date, (d) => {
    d.workouts = d.workouts.filter((w) => !w.fromPlan);
    d.workouts.push({ activity: 'strength_heavy', minutes: PLAN.days[key].minutes, kcal: null, fromPlan: true });
    return d;
  });
  planDay = null;
  commit(next);
  $('#session-msg').textContent = `Session ${key} saved and added to your daily log.`;
});

$('#clear-session').addEventListener('click', () => {
  const { [date]: _removed, ...rest } = state.sessions;
  const next = updateDay({ ...state, sessions: rest }, date, (d) => {
    d.workouts = d.workouts.filter((w) => !w.fromPlan);
    return d;
  });
  commit(next);
  $('#session-msg').textContent = 'Session cleared.';
});

$('#meal-form').addEventListener('submit', (e) => {
  e.preventDefault();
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
  e.target.elements.name.focus();
});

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
    date = e.target.value;
    render();
  }
});
$('#prev-day').addEventListener('click', () => {
  planDay = null;
  date = shiftIso(date, -1);
  render();
});
$('#next-day').addEventListener('click', () => {
  planDay = null;
  date = shiftIso(date, 1);
  render();
});
$('#today').addEventListener('click', () => {
  planDay = null;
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
        const names = r.added.map((m) => m.name).join(', ');
        showToast(`Claude added ${r.added.length === 1 ? 'a meal' : `${r.added.length} meals`}: ${names}`);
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
