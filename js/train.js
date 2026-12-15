/* Train tab: program, templates, workout logger, history, tools */
'use strict';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
let trainView = 'main'; // main | history

function todaysTemplate() {
  const id = S.training.schedule[new Date().getDay()];
  return id ? S.templates.find(t => t.id === id) : null;
}
const doneToday = () => S.workouts.some(w => dkey(new Date(w.date)) === today());

function mkEx(name, sets = 3, reps = '8-12', rest = S.training.rest) {
  const last = lastSets(name) || [];
  const sug = suggest(name, reps);
  let n = sets;
  if (S.training.deload) n = Math.max(1, Math.ceil(sets * 0.6));
  const out = [];
  for (let i = 0; i < n; i++) {
    const l = last[i] || last[last.length - 1];
    const pw = sug ? String(sug.w) : (l ? l.w : '');
    out.push({ w: '', r: '', rir: '', done: false, pw, pr: l ? l.r : '' });
  }
  return { name, reps, rest, sets: out, why: sug ? sug.why : '' };
}

function startWorkout(tid) {
  const t = S.templates.find(x => x.id === tid);
  S.active = { name: t ? t.name : 'Workout', tid: t ? t.id : null, start: Date.now(), deload: !!S.training.deload,
    exercises: t ? t.ex.map(e => mkEx(e.name, e.sets, e.reps, e.rest)) : [] };
  if (!S.training.programStart) S.training.programStart = today();
  save(); go('train'); window.scrollTo(0, 0);
}

async function finishWorkout() {
  const A = S.active;
  const ex = A.exercises.map(e => ({ name: e.name, sets: e.sets.filter(s => s.done).map(s => ({ w: s.w, r: s.r, rir: s.rir })) })).filter(e => e.sets.length);
  if (!ex.length) {
    if (await confirmSheet('Discard workout?', 'No sets are marked complete.', 'Discard', true)) { S.active = null; save(); Rest.stop(); render(); }
    return;
  }
  let prs = 0;
  ex.forEach(e => { const prev = bestE1(e.name); const b = Math.max(...e.sets.map(s => e1rmEx(e.name, s.w, s.r))); if (prev > 0 && b > prev) prs++; });
  S.workouts.push({ id: uid(), name: A.name, date: A.start, dur: Math.round((Date.now() - A.start) / 1000), deload: A.deload, exercises: ex });
  S.active = null; save(); Rest.stop();
  render(); window.scrollTo(0, 0);
  toast('Workout saved' + (prs ? ` · ${prs} PR${prs > 1 ? 's' : ''}` : ''));
}

/* ---------- Rest timer ---------- */
const Rest = {
  end: 0, timer: null, ctx: null,
  start(sec) { Rest.end = Date.now() + sec * 1000; $('#rest').classList.add('show'); clearInterval(Rest.timer); Rest.tick(); Rest.timer = setInterval(Rest.tick, 250); },
  tick() {
    const left = Math.round((Rest.end - Date.now()) / 1000);
    $('#rest-t').textContent = left > 0 ? fmtTime(left) : 'Go';
    if (left <= 0) { clearInterval(Rest.timer); Rest.beep(); }
  },
  adj(d) { Rest.end += d * 1000; if (Rest.end > Date.now()) { clearInterval(Rest.timer); Rest.timer = setInterval(Rest.tick, 250); } Rest.tick(); },
  stop() { clearInterval(Rest.timer); $('#rest').classList.remove('show'); },
  beep() {
    try {
      Rest.ctx = Rest.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = Rest.ctx.createOscillator(), g = Rest.ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(Rest.ctx.destination);
      o.start(); o.stop(Rest.ctx.currentTime + 0.35);
    } catch (e) {}
    if (navigator.vibrate) navigator.vibrate(300);
  }
};

/* ---------- Render ---------- */
function renderTrain() {
  if (S.active) return renderLogger();
  if (trainView === 'history') return renderHistory();
  const tt = todaysTemplate();
  let h = '';
  if (S.training.deload) h += `<div class="banner warn">Deload week is on: fewer sets and about 10% lighter. <button class="link" data-act="deload-off">End deload</button></div>`;
  h += `<div class="card"><div class="eyebrow">Today · ${DAY_NAMES[new Date().getDay()]}</div>`;
  if (doneToday()) h += `<p><b>Workout done.</b> <span class="muted">Nice work.</span></p>`;
  if (tt) h += `<div class="row"><div><div class="h2">${esc(tt.name)}</div><div class="muted">${tt.ex.length} exercises</div></div><button class="primary" data-act="w-start" data-id="${tt.id}">Start</button></div>`;
  else h += `<p class="muted">${S.templates.length ? 'Rest day on your schedule.' : 'No program yet. Generate one or build your own templates.'}</p>`;
  h += `</div>`;

  h += `<div class="section-head"><h2>Templates</h2><span><button class="ghost" data-act="prog-gen">Generate program</button><button class="ghost" data-act="tpl-new">+ New</button></span></div>`;
  if (!S.templates.length) h += `<div class="card muted">Your workout templates will show here.</div>`;
  for (const t of S.templates) {
    const days = Object.entries(S.training.schedule).filter(([, id]) => id === t.id).map(([d]) => DAY_NAMES[d]);
    h += `<div class="card"><div class="row"><div class="grow" data-act="tpl-edit" data-id="${t.id}"><b>${esc(t.name)}</b>
      <div class="muted">${days.length ? days.join(', ') + ' · ' : ''}${esc(t.ex.slice(0, 3).map(e => e.name).join(', '))}${t.ex.length > 3 ? '…' : ''}</div></div>
      <button data-act="w-start" data-id="${t.id}">Start</button></div></div>`;
  }
  h += `<button class="block" data-act="w-start" data-id="">Start empty workout</button>`;

  // Weekly volume
  const v = weeklyVolume();
  h += `<div class="section-head"><h2>Volume this week</h2><span class="muted">hard sets</span></div><div class="card">`;
  for (const m of MUSCLES) {
    const n = v[m], cls = n < VOLUME_BANDS.low ? 'low' : n <= VOLUME_BANDS.high ? 'ok' : 'hi';
    h += `<div class="vol-row"><span>${m}</span>${bar(n / 24 * 100, cls)}<b>${r1(n)}</b></div>`;
  }
  h += `<p class="muted small">Under ${VOLUME_BANDS.low}: low · ${VOLUME_BANDS.maintain}–${VOLUME_BANDS.high}: productive · over ${VOLUME_BANDS.high}: high</p></div>`;

  h += `<div class="section-head"><h2>Tools</h2></div><div class="tool-grid">
    <button data-act="train-history">History</button><button data-act="plate-calc">Plate calculator</button>
    <button data-act="${S.training.deload ? 'deload-off' : 'deload-on'}">${S.training.deload ? 'End deload' : 'Deload week'}</button>
    <button data-act="train-settings">Training settings</button></div>`;
  return h;
}

function renderLogger() {
  const A = S.active;
  let h = `<div class="logger-head"><div><div class="h2">${esc(A.name)}${A.deload ? ' <span class="pill warn">Deload</span>' : ''}</div><div class="muted" id="elapsed"></div></div>
    <button class="primary" data-act="w-finish">Finish</button></div>`;
  A.exercises.forEach((e, ei) => {
    const last = lastSets(e.name), best = bestE1(e.name);
    const todayBest = Math.max(0, ...e.sets.filter(s => s.done).map(s => e1rmEx(e.name, s.w, s.r)));
    let stat = todayBest ? `e1RM ${r0(todayBest)}${best > 0 && todayBest > best ? ' <span class="pr">PR</span>' : ''}` : best ? `Best e1RM ${r0(best)}` : '';
    h += `<div class="card ex-card"><div class="row"><b class="grow">${esc(e.name)}</b>
      <button class="icon-btn" data-act="ex-menu" data-ei="${ei}" aria-label="Exercise options">•••</button></div>
      <div class="muted small">${last ? 'Last: ' + last.map(s => esc(s.w) + '×' + esc(s.r)).join(', ') : 'No history yet'} · Target ${esc(e.reps)}</div>
      ${e.why ? `<div class="hint">${esc(e.why)}</div>` : ''}
      <table class="sets"><thead><tr><th>Set</th><th>${wUnit()}</th><th>Reps</th><th>RIR</th><th></th></tr></thead><tbody>`;
    e.sets.forEach((s, si) => {
      h += `<tr class="${s.done ? 'done' : ''}"><td>${si + 1}</td>
        <td><input type="number" inputmode="decimal" step="any" value="${esc(s.w)}" placeholder="${esc(s.pw)}" data-set="${ei}.${si}.w"></td>
        <td><input type="number" inputmode="numeric" value="${esc(s.r)}" placeholder="${esc(s.pr)}" data-set="${ei}.${si}.r"></td>
        <td><input type="number" inputmode="numeric" value="${esc(s.rir)}" placeholder="–" data-set="${ei}.${si}.rir"></td>
        <td><button class="chk" data-act="set-done" data-ei="${ei}" data-si="${si}" aria-label="Complete set ${si + 1}">✓</button></td></tr>`;
    });
    h += `</tbody></table><div class="row"><span><button class="ghost" data-act="set-add" data-ei="${ei}">+ Set</button><button class="ghost" data-act="set-rm" data-ei="${ei}">− Set</button></span>
      <span class="muted small">${stat}</span></div></div>`;
  });
  h += `<div class="card"><input class="txt" id="newex" placeholder="Add exercise" list="exlist" autocomplete="off">
    <datalist id="exlist">${allExNames().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <button class="block" data-act="ex-add" style="margin-top:8px">Add exercise</button></div>
    <button class="block btn-danger" data-act="w-discard">Discard workout</button>`;
  return h;
}

function renderHistory() {
  let h = `<div class="section-head"><button class="ghost" data-act="train-main">‹ Train</button></div>`;
  if (!S.workouts.length) return h + `<div class="card"><b>No workouts yet</b><p class="muted">Finished workouts show up here.</p></div>`;
  h += '<div class="card"><b>Best lifts (estimated 1RM)</b>';
  allExNames(true).map(n => [n, bestE1(n)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 10)
    .forEach(([n, v]) => h += `<div class="row line"><span>${esc(n)}</span><b>${r0(v)} ${wUnit()}</b></div>`);
  h += '</div>';
  [...S.workouts].sort((a, b) => b.date - a.date).slice(0, 100).forEach(w => {
    const sets = w.exercises.reduce((a, e) => a + e.sets.length, 0);
    const vol = w.exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + (+s.w || 0) * (+s.r || 0), 0), 0);
    h += `<div class="card"><div class="row"><b>${esc(w.name)}${w.deload ? ' <span class="pill warn">Deload</span>' : ''}</b><button class="ghost btn-danger" data-act="w-del" data-id="${esc(w.id)}">Delete</button></div>
      <div class="muted small">${new Date(w.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${Math.round(w.dur / 60)} min · ${sets} sets · ${r0(vol).toLocaleString()} ${wUnit()}</div>`
      + w.exercises.map(e => `<div class="hist-ex">${esc(e.name)} <span class="muted">${e.sets.map(s => esc(s.w) + '×' + esc(s.r)).join(', ')}</span></div>`).join('') + '</div>';
  });
  return h;
}

/* ---------- Template editor ---------- */
function tplEditor(t) {
  const isNew = !t;
  t = t ? JSON.parse(JSON.stringify(t)) : { id: uid(), name: '', ex: [] };
  const days = Object.entries(S.training.schedule).filter(([, id]) => id === t.id).map(([d]) => +d);
  const draw = () => {
    const body = $('.sheet-body', topSheet());
    body.innerHTML = `<label class="fld">Name<input class="txt" name="name" value="${esc(t.name)}" placeholder="Push day"></label>
      <div class="fld">Days</div><div class="day-pick">${DAY_NAMES.map((d, i) => `<label><input type="checkbox" data-day="${i}" ${days.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>
      <div class="fld">Exercises</div>
      ${t.ex.map((e, i) => `<div class="tpl-ex"><div class="row"><b class="grow">${esc(e.name)}</b>
        <button class="icon-btn" data-k="up" data-i="${i}" aria-label="Move up">↑</button><button class="icon-btn" data-k="rm" data-i="${i}" aria-label="Remove">✕</button></div>
        <div class="tpl-fields"><label>Sets<input type="number" inputmode="numeric" data-f="sets" data-i="${i}" value="${e.sets}"></label>
        <label>Reps<input data-f="reps" data-i="${i}" value="${esc(e.reps)}"></label>
        <label>Rest s<input type="number" inputmode="numeric" data-f="rest" data-i="${i}" value="${e.rest}"></label></div></div>`).join('') || '<p class="muted">No exercises yet.</p>'}
      <div class="row" style="margin-top:8px"><input class="txt grow" id="tpl-new-ex" list="exlist2" placeholder="Add exercise" autocomplete="off"><button data-k="add">Add</button></div>
      <datalist id="exlist2">${allExNames().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <div class="btn-row">${isNew ? '' : '<button class="btn-danger" data-k="del">Delete</button>'}<button class="primary" data-k="save">Save</button></div>`;
  };
  const w = openSheet(isNew ? 'New template' : 'Edit template', '');
  draw();
  w.addEventListener('input', ev => {
    const el = ev.target;
    if (el.name === 'name') t.name = el.value;
    if (el.dataset.f) { const e = t.ex[+el.dataset.i]; e[el.dataset.f] = el.dataset.f === 'reps' ? el.value : (+el.value || 0); }
  });
  w.addEventListener('change', ev => {
    const d = ev.target.dataset.day; if (d == null) return;
    const i = +d; const at = days.indexOf(i); if (ev.target.checked && at < 0) days.push(i); else if (!ev.target.checked && at >= 0) days.splice(at, 1);
  });
  w.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k, i = +b.dataset.i;
    if (k === 'up' && i > 0) { [t.ex[i - 1], t.ex[i]] = [t.ex[i], t.ex[i - 1]]; draw(); }
    if (k === 'rm') { t.ex.splice(i, 1); draw(); }
    if (k === 'add') {
      const n = $('#tpl-new-ex', w).value.trim(); if (!n) return toast('Type an exercise name');
      const x = exInfo(n);
      t.ex.push({ name: x ? x.n : n, sets: 3, reps: x && x.c ? '6-10' : '10-15', rest: x && x.c ? 150 : 75 }); draw();
    }
    if (k === 'save') {
      if (!t.name.trim()) return toast('Give the template a name');
      const idx = S.templates.findIndex(x => x.id === t.id);
      if (idx >= 0) S.templates[idx] = t; else S.templates.push(t);
      for (const d of Object.keys(S.training.schedule)) if (S.training.schedule[d] === t.id) delete S.training.schedule[d];
      days.forEach(d => S.training.schedule[d] = t.id);
      save(); closeSheet(); render(); toast('Template saved');
    }
    if (k === 'del' && await confirmSheet('Delete template?', `"${t.name}" will be removed. Your history stays.`, 'Delete', true)) {
      S.templates = S.templates.filter(x => x.id !== t.id);
      for (const d of Object.keys(S.training.schedule)) if (S.training.schedule[d] === t.id) delete S.training.schedule[d];
      save(); closeSheet(); render();
    }
  });
}

function programGenerator() {
  const w = openSheet('Generate program', `
    <label class="fld">Days per week<select name="days"><option value="3">3 – full body</option><option value="4" selected>4 – upper / lower</option><option value="5">5 – upper / lower / push / pull / legs</option><option value="6">6 – push / pull / legs ×2</option></select></label>
    <label class="fld">Equipment<select name="equip"><option value="gym">Full gym</option><option value="dumbbell">Dumbbells and bodyweight</option><option value="bodyweight">Bodyweight only</option></select></label>
    <label class="fld">Focus<select name="focus"><option value="hypertrophy">Muscle size (hypertrophy)</option><option value="strength">Strength</option></select></label>
    <p class="muted small">This replaces previously generated templates. Templates you made yourself are kept.</p>
    <div class="btn-row"><button data-k="no">Cancel</button><button class="primary" data-k="go">Generate</button></div>`);
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'no') return closeSheet();
    const v = formVals(w);
    const p = generateProgram({ days: +v.days, equip: v.equip, focus: v.focus });
    const oldIds = S.templates.filter(t => t.gen).map(t => t.id);
    S.templates = S.templates.filter(t => !t.gen).concat(p.templates);
    for (const d of Object.keys(S.training.schedule)) if (oldIds.includes(S.training.schedule[d])) delete S.training.schedule[d];
    Object.assign(S.training.schedule, p.schedule);
    S.training.programStart = today(); S.training.equip = v.equip;
    save(); closeSheet(); render(); toast('Program created. Tap a template to adjust it.');
  });
}

function plateCalc(prefill) {
  const barDef = imperial() ? 45 : 20;
  const w = openSheet('Plate calculator', `
    <div class="row"><label class="fld grow">Target (${wUnit()})<input class="txt" type="number" inputmode="decimal" name="t" value="${esc(prefill || '')}"></label>
    <label class="fld" style="width:110px">Bar<input class="txt" type="number" inputmode="decimal" name="bar" value="${barDef}"></label></div>
    <div id="plate-out" class="plate-out muted">Enter a weight</div>`);
  const calc = () => {
    const v = formVals(w), t = +v.t, b = +v.bar, out = $('#plate-out', w);
    if (!t) { out.textContent = 'Enter a weight'; return; }
    const r = plates(t, b);
    if (!r) { out.textContent = 'Target is lighter than the bar'; return; }
    out.innerHTML = r.plates.length ? `<div class="plates">${r.plates.map(p => `<span class="plate">${p}</span>`).join('')}</div><div>per side${r.leftover ? ` · ${r.leftover} ${wUnit()} can't be made exactly` : ''}</div>` : 'Just the bar';
  };
  w.addEventListener('input', calc); calc();
}

function exMenu(ei) {
  const e = S.active.exercises[ei];
  const opts = swapOptions(e.name, S.training.equip || 'gym').slice(0, 8);
  const w = openSheet(e.name, `
    <div class="fld">Swap for</div><div class="chip-list">${opts.map(n => `<button class="chip" data-k="swap" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <div class="btn-col"><button data-k="plates">Plate calculator</button><button data-k="up">Move up</button><button class="btn-danger" data-k="rm">Remove exercise</button></div>`);
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'swap') { const ne = mkEx(b.dataset.n, e.sets.length, e.reps, e.rest); S.active.exercises[ei] = ne; save(); closeSheet(); render(); }
    if (k === 'plates') { const s = e.sets.find(x => !x.done) || e.sets[0]; closeSheet(); plateCalc(s.w || s.pw); }
    if (k === 'up' && ei > 0) { const a = S.active.exercises; [a[ei - 1], a[ei]] = [a[ei], a[ei - 1]]; save(); closeSheet(); render(); }
    if (k === 'rm') { S.active.exercises.splice(ei, 1); save(); closeSheet(); render(); }
  });
}

function trainSettings() {
  const t = S.training;
  const w = openSheet('Training settings', `
    <label class="fld">Progression model<select name="model">
      <option value="double" ${t.model === 'double' ? 'selected' : ''}>Double progression: add weight once every set hits the top of the rep range</option>
      <option value="rir" ${t.model === 'rir' ? 'selected' : ''}>RIR-based: adjust weight from your reps in reserve</option>
      <option value="percent" ${t.model === 'percent' ? 'selected' : ''}>Percentage-based: weight from your best estimated 1RM</option></select></label>
    <label class="fld">Default rest (seconds)<input class="txt" type="number" inputmode="numeric" name="rest" value="${t.rest}"></label>
    <label class="fld">Equipment for swaps<select name="equip">
      <option value="gym" ${(t.equip || 'gym') === 'gym' ? 'selected' : ''}>Full gym</option><option value="dumbbell" ${t.equip === 'dumbbell' ? 'selected' : ''}>Dumbbells and bodyweight</option><option value="bodyweight" ${t.equip === 'bodyweight' ? 'selected' : ''}>Bodyweight only</option></select></label>
    <div class="btn-row"><button class="primary" data-k="save">Save</button></div>`);
  w.addEventListener('click', ev => {
    if (!ev.target.closest('[data-k="save"]')) return;
    const v = formVals(w);
    t.model = v.model; t.rest = clamp(+v.rest || 120, 15, 600); t.equip = v.equip;
    save(); closeSheet(); render(); toast('Saved');
  });
}

/* ---------- Actions ---------- */
on('w-start', el => { if (S.active) return toast('Finish or discard the current workout first'); startWorkout(el.dataset.id); });
on('w-finish', () => finishWorkout());
on('w-discard', async () => { if (await confirmSheet('Discard workout?', 'Nothing from this session will be saved.', 'Discard', true)) { S.active = null; save(); Rest.stop(); render(); } });
on('set-done', el => {
  const e = S.active.exercises[+el.dataset.ei], s = e.sets[+el.dataset.si];
  if (!s.done) {
    if (s.w === '') s.w = s.pw;
    if (s.r === '') s.r = s.pr;
    if (s.w === '' || s.r === '') return toast('Enter weight and reps first');
    s.done = true; Rest.start(e.rest || S.training.rest);
  } else s.done = false;
  save(); render();
});
on('set-add', el => { const e = S.active.exercises[+el.dataset.ei], p = e.sets[e.sets.length - 1] || {}; e.sets.push({ w: '', r: '', rir: '', done: false, pw: p.w || p.pw || '', pr: p.r || p.pr || '' }); save(); render(); });
on('set-rm', el => { const e = S.active.exercises[+el.dataset.ei]; if (e.sets.length > 1) { e.sets.pop(); save(); render(); } });
on('ex-add', () => {
  const n = $('#newex').value.trim(); if (!n) return toast('Type an exercise name first');
  const x = exInfo(n);
  S.active.exercises.push(mkEx(x ? x.n : n, 3, x && x.c ? '6-10' : '10-15', x && x.c ? 150 : 75)); save(); render();
});
on('ex-menu', el => exMenu(+el.dataset.ei));
on('w-del', async el => { if (await confirmSheet('Delete workout?', 'This removes it from your history.', 'Delete', true)) { S.workouts = S.workouts.filter(w => w.id !== el.dataset.id); save(); render(); } });
on('tpl-new', () => tplEditor(null));
on('tpl-edit', el => tplEditor(S.templates.find(t => t.id === el.dataset.id)));
on('prog-gen', () => programGenerator());
on('plate-calc', () => plateCalc());
on('train-settings', () => trainSettings());
on('train-history', () => { trainView = 'history'; render(); window.scrollTo(0, 0); });
on('train-main', () => { trainView = 'main'; render(); window.scrollTo(0, 0); });
on('deload-on', () => { S.training.deload = true; save(); render(); toast('Deload week on'); });
on('deload-off', () => { S.training.deload = false; S.training.lastDeload = today(); save(); render(); toast('Deload finished'); });
on('rest-adj', el => Rest.adj(+el.dataset.d));
on('rest-skip', () => Rest.stop());

document.addEventListener('input', ev => {
  const k = ev.target.dataset && ev.target.dataset.set;
  if (!k || !S.active) return;
  const [ei, si, f] = k.split('.');
  S.active.exercises[+ei].sets[+si][f] = ev.target.value; save();
});
