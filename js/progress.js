/* Progress tab: goals, charts, body entries, measurements, photos, weekly check-in */
'use strict';

const METHODS = ['Smart scale', 'DEXA', 'InBody', 'Bod Pod', 'Calipers', 'Tape (Navy)', 'Visual estimate'];
const MEAS = [['neck', 'Neck'], ['chest', 'Chest'], ['arms', 'Arms'], ['waist', 'Waist'], ['hips', 'Hips'], ['thighs', 'Thighs'], ['calves', 'Calves']];
let progRange = 90, liftSel = null, bfMethod = null;
const photoURLs = new Map();
let photos = [];

async function loadPhotos() {
  try { photos = (await DB.photoAll()).sort((a, b) => a.date < b.date ? -1 : 1); } catch (e) { photos = []; }
}
const photoURL = p => { if (!photoURLs.has(p.id)) photoURLs.set(p.id, URL.createObjectURL(p.blob)); return photoURLs.get(p.id); };

function feasPill(f) {
  if (!f) return '';
  const m = { realistic: ['ok', 'Realistic'], aggressive: ['warn', 'Aggressive'], unlikely: ['bad', 'Unlikely'], done: ['ok', 'Done'] }[f];
  return `<span class="pill ${m[0]}">${m[1]}</span>`;
}

function renderProgress() {
  let h = '';
  // Goals
  h += `<div class="section-head"><h2>Goals</h2><button class="ghost" data-act="goal-add">+ Add goal</button></div>`;
  const ph = S.nutrition.phase, rp = S.nutrition.ratePct;
  h += `<div class="card"><div class="row"><div><b>${ph === 'bulk' ? 'Lean bulk' : ph === 'cut' ? 'Cut' : 'Maintenance'}</b>
    <div class="muted small">${ph === 'maintain' ? 'Hold bodyweight steady' : `${ph === 'cut' ? 'Lose' : 'Gain'} ${rp}% of bodyweight per week`}</div></div>
    <button data-act="phase-edit">Change</button></div></div>`;
  if (!S.goals.length) h += `<div class="card muted">Add a strength goal (bench 225 × 5) or a physique goal (185 lb at 12% body fat).</div>`;
  for (const g of S.goals) {
    const r = evalGoal(g);
    h += `<div class="card" data-act="goal-edit" data-id="${g.id}"><div class="row"><b class="grow">${esc(goalTitle(g))}</b>${feasPill(r.feas)}</div>
      ${bar(r.pct || 0)}<div class="muted small">${esc(r.detail || '')}</div>
      ${r.plan ? `<div class="small">Plan: ${esc(r.plan)}${r.months ? ` · about ${r1(r.months)} months` : ''}</div>` : ''}
      ${r.eta ? `<div class="small">Projected: ${fmtDate(r.eta, { month: 'short', year: 'numeric' })}${g.deadline ? ` · deadline ${fmtDate(g.deadline, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}</div>` : ''}</div>`;
  }

  // Check-in
  h += `<div class="section-head"><h2>Weekly check-in</h2><button class="ghost" data-act="checkin">${checkinDue() ? 'Open' : 'View'}</button></div>`;
  const last = S.nutrition.checkins[S.nutrition.checkins.length - 1];
  h += `<div class="card">${last ? `<div class="muted small">Last check-in ${fmtDate(last.date)}: target ${last.from} → ${last.to} kcal</div>` : '<div class="muted small">No check-ins yet. After about two weeks of logging food and weight, the app estimates your real TDEE and adjusts your calories.</div>'}</div>`;

  // Range picker
  h += `<div class="section-head"><h2>Body</h2><div class="seg small-seg">${[[30, '1M'], [90, '3M'], [180, '6M'], [365, '1Y'], [9999, 'All']].map(([d, l]) => `<button data-act="prog-range" data-d="${d}" class="${progRange === d ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
  const from = addDays(today(), -progRange), toT = k => parseD(k).getTime();
  const ts = trendSeries().filter(x => x.date >= from);
  const tw = trendWeightKg(), rate = weeklyRateKg();
  h += `<div class="card"><div class="row"><div><div class="muted small">Trend weight</div><div class="big">${tw ? fmtW(tw) : '–'}</div></div>
    <div class="right"><div class="muted small">Weekly change</div><b>${rate != null ? (rate >= 0 ? '+' : '−') + r1(Math.abs(kgToDisp(rate))) + ' ' + wUnit() : '–'}</b></div></div>
    ${lineChart([{ name: 'Daily', pts: ts.map(x => [toT(x.date), r1(kgToDisp(x.raw))]), cls: 'c3', dots: true, line: false }, { name: 'Trend', pts: ts.map(x => [toT(x.date), r1(kgToDisp(x.trend))]), cls: 'c1' }], { label: 'Weight', empty: 'Log at least two weigh-ins to see your trend' })}
    <button class="block" data-act="body-add">Log weight or body fat</button></div>`;

  // Body composition, one method at a time
  const comp = bodySorted().filter(b => b.date >= from && (b.bf != null || b.lbmKg));
  const methods = [...new Set(comp.map(b => b.method || 'Unknown'))];
  if (!bfMethod || !methods.includes(bfMethod)) bfMethod = methods[methods.length - 1] || null;
  const cm = comp.filter(b => (b.method || 'Unknown') === bfMethod);
  const bfPts = cm.filter(b => b.bf != null).map(b => [toT(b.date), r1(b.bf)]);
  const lbmPts = cm.map(b => { const l = b.lbmKg || (b.weightKg && b.bf != null ? b.weightKg * (1 - b.bf / 100) : null); return l ? [toT(b.date), r1(kgToDisp(l))] : null; }).filter(Boolean);
  const lbmNow = currentLbmKg();
  h += `<div class="card"><div class="row"><div><div class="muted small">Body fat</div><div class="big">${latestBf() ? r1(latestBf().bf) + '%' : '–'}</div></div>
    <div class="right"><div class="muted small">Lean mass</div><b>${lbmNow ? fmtW(lbmNow) : '–'}</b></div></div>
    ${methods.length > 1 ? `<div class="seg small-seg wrap">${methods.map(m => `<button data-act="bf-method" data-m="${esc(m)}" class="${m === bfMethod ? 'on' : ''}">${esc(m)}</button>`).join('')}</div>` : ''}
    <div class="muted small">Body fat %</div>${lineChart([{ pts: bfPts, cls: 'c2', dots: true }], { label: 'Body fat', empty: 'Two or more readings with the same method are needed' })}
    <div class="muted small">Lean mass (${wUnit()})</div>${lineChart([{ pts: lbmPts, cls: 'c4', dots: true }], { label: 'Lean mass', h: 140 })}
    <p class="muted small">Compare readings from the same method only. Different methods can differ by 3–5%.</p></div>`;

  // Strength
  const names = allExNames(true);
  if (!liftSel || !names.includes(liftSel)) liftSel = names.map(n => [n, exSessions(n).length]).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  h += `<div class="section-head"><h2>Strength</h2></div><div class="card">`;
  if (liftSel) {
    const pts = exSessions(liftSel).filter(s => s.date >= toT(from)).map(s => [s.date, r0(s.best)]);
    h += `<select class="txt" data-change="lift-sel">${names.map(n => `<option ${n === liftSel ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <div class="row" style="margin-top:8px"><span class="muted small">Estimated 1RM (${wUnit()})</span><b>Best ${r0(bestE1(liftSel))}</b></div>
      ${lineChart([{ pts, cls: 'c1', dots: true }], { label: 'Estimated 1RM', fmtY: v => r0(v) })}`;
  } else h += `<p class="muted">Finish a workout to see strength trends.</p>`;
  h += '</div>';

  // Activity (Apple Watch via Shortcut)
  const act = Object.entries(S.activity).filter(([k]) => k >= from).sort();
  if (act.length) {
    const avg = act.reduce((a, [, v]) => a + (v.steps || 0), 0) / act.length;
    h += `<div class="section-head"><h2>Activity</h2><span class="muted small">from Apple Watch</span></div><div class="card"><div class="row"><span class="muted small">Average steps</span><b>${r0(avg).toLocaleString()}</b></div>
      ${lineChart([{ pts: act.map(([k, v]) => [toT(k), v.steps || 0]), cls: 'c2', dots: true }], { label: 'Steps', fmtY: v => r0(v / 1000) + 'k' })}</div>`;
  }

  // Measurements
  h += `<div class="section-head"><h2>Measurements</h2><button class="ghost" data-act="meas-add">+ Add</button></div><div class="card">`;
  const ms = [...S.measurements].sort((a, b) => a.date < b.date ? -1 : 1);
  if (!ms.length) h += `<p class="muted">Track arms, chest, waist and more with a tape measure.</p>`;
  else {
    const first = ms[0], lastM = ms[ms.length - 1];
    h += `<div class="muted small">Since ${fmtDate(first.date, { month: 'short', day: 'numeric', year: 'numeric' })}</div>`;
    for (const [k, l] of MEAS) {
      if (lastM[k] == null) continue;
      const d = first[k] != null ? lastM[k] - first[k] : 0;
      h += `<div class="row line"><span>${l}</span><span><b>${r1(cmToDisp(lastM[k]))} ${lenUnit()}</b> <span class="muted small">${d ? (d > 0 ? '+' : '−') + r1(Math.abs(cmToDisp(d))) : ''}</span></span></div>`;
    }
    h += `<button class="ghost" data-act="meas-list">All entries</button>`;
  }
  h += '</div>';

  // Photos
  h += `<div class="section-head"><h2>Photos</h2><span><button class="ghost" data-act="photo-compare">Compare</button><button class="ghost" data-act="photo-add">+ Add</button></span></div>`;
  if (!photos.length) h += `<div class="card muted">Take photos in the same spot and light each time. The camera shows a faint overlay of your last photo to help you match the pose.</div>`;
  else h += `<div class="photo-grid">${[...photos].reverse().slice(0, 12).map(p => `<button class="photo" data-act="photo-view" data-id="${p.id}"><img src="${photoURL(p)}" alt="${esc(p.pose)} ${esc(p.date)}"><span>${fmtDate(p.date)} · ${esc(p.pose)}</span></button>`).join('')}</div>`;
  return h;
}

/* ---------- Body entries ---------- */
function bodySheet(entry) {
  const e = entry || { date: today(), method: (bodySorted().filter(b => b.method).pop() || {}).method || 'Smart scale' };
  const w = openSheet(entry ? 'Edit entry' : 'Log body data', `
    <label class="fld">Date<input class="txt" type="date" name="date" value="${e.date}" max="${today()}"></label>
    <label class="fld">Weight (${wUnit()})<input class="txt" type="number" inputmode="decimal" step="any" name="w" value="${e.weightKg ? r1(kgToDisp(e.weightKg)) : ''}"></label>
    <div class="row"><label class="fld grow">Body fat %<input class="txt" type="number" inputmode="decimal" step="any" name="bf" value="${e.bf ?? ''}"></label>
    <label class="fld grow">Lean mass (${wUnit()})<input class="txt" type="number" inputmode="decimal" step="any" name="lbm" value="${e.lbmKg ? r1(kgToDisp(e.lbmKg)) : ''}"></label></div>
    <label class="fld">Method (for body fat)<select name="method">${METHODS.map(m => `<option ${m === e.method ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <p class="muted small">Weigh in the morning, after the bathroom, before eating. Only fill in what you measured.</p>
    <div class="btn-row">${entry ? '<button class="btn-danger" data-k="del">Delete</button>' : ''}<button class="primary" data-k="save">Save</button></div>`);
  w.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'del') { S.body = S.body.filter(x => x.id !== entry.id); save(); closeAllSheets(); render(); return; }
    const v = formVals(w);
    const wk = dispToKg(num(v.w)), bf = num(v.bf), lbm = dispToKg(num(v.lbm));
    if (!wk && bf == null && !lbm) return toast('Enter at least one value');
    if (bf != null && (bf < 2 || bf > 60)) return toast('Body fat should be between 2 and 60%');
    const rec = { id: entry ? entry.id : uid(), date: v.date || today(), weightKg: wk, bf, lbmKg: lbm, method: (bf != null || lbm) ? v.method : null };
    if (entry) Object.assign(entry, rec); else S.body.push(rec);
    save(); closeAllSheets(); render(); toast('Saved');
  });
}
function bodyListSheet() {
  const rows = bodySorted().reverse().map(b => `<div class="entry" data-k="e" data-id="${b.id}"><div class="grow"><div>${fmtDate(b.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
    <div class="muted small">${[b.weightKg ? fmtW(b.weightKg) : null, b.bf != null ? b.bf + '% BF' : null, b.lbmKg ? 'LBM ' + fmtW(b.lbmKg) : null, b.method].filter(Boolean).join(' · ')}</div></div></div>`).join('');
  const w = openSheet('Body entries', rows || '<p class="muted">No entries yet.</p>');
  w.addEventListener('click', ev => { const b = ev.target.closest('[data-k="e"]'); if (b) bodySheet(S.body.find(x => x.id === b.dataset.id)); });
}

/* ---------- Measurements ---------- */
function measSheet(entry) {
  const e = entry || { date: today() };
  const w = openSheet(entry ? 'Edit measurements' : 'Add measurements', `
    <label class="fld">Date<input class="txt" type="date" name="date" value="${e.date}" max="${today()}"></label>
    <div class="grid2">${MEAS.map(([k, l]) => `<label class="fld">${l} (${lenUnit()})<input class="txt" type="number" inputmode="decimal" step="any" name="${k}" value="${e[k] != null ? r1(cmToDisp(e[k])) : ''}"></label>`).join('')}</div>
    <div class="btn-row">${entry ? '<button class="btn-danger" data-k="del">Delete</button>' : ''}<button class="primary" data-k="save">Save</button></div>`);
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'del') { S.measurements = S.measurements.filter(x => x.id !== entry.id); save(); closeAllSheets(); render(); return; }
    const v = formVals(w), rec = { id: entry ? entry.id : uid(), date: v.date || today() };
    let any = false; MEAS.forEach(([k]) => { const n = num(v[k]); rec[k] = n != null ? dispToCm(n) : null; if (n != null) any = true; });
    if (!any) return toast('Enter at least one measurement');
    if (entry) Object.assign(entry, rec); else S.measurements.push(rec);
    save(); closeAllSheets(); render(); toast('Saved');
  });
}
function measListSheet() {
  const rows = [...S.measurements].sort((a, b) => a.date < b.date ? 1 : -1).map(m => `<div class="entry" data-k="e" data-id="${m.id}"><div class="grow"><div>${fmtDate(m.date, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
    <div class="muted small">${MEAS.filter(([k]) => m[k] != null).map(([k, l]) => `${l} ${r1(cmToDisp(m[k]))}`).join(' · ')}</div></div></div>`).join('');
  const w = openSheet('Measurements', rows);
  w.addEventListener('click', ev => { const b = ev.target.closest('[data-k="e"]'); if (b) measSheet(S.measurements.find(x => x.id === b.dataset.id)); });
}

/* ---------- Goals ---------- */
function goalSheet(g) {
  const isNew = !g;
  g = g || { type: 'strength' };
  const w = openSheet(isNew ? 'New goal' : 'Edit goal', '');
  const draw = type => {
    $('.sheet-body', w).innerHTML = `
      <div class="seg"><button data-k="type" data-t="strength" class="${type === 'strength' ? 'on' : ''}">Strength</button><button data-k="type" data-t="physique" class="${type === 'physique' ? 'on' : ''}">Physique</button></div>
      ${type === 'strength' ? `
        <label class="fld">Exercise<input class="txt" name="exercise" list="goal-ex" value="${esc(g.exercise || '')}" autocomplete="off"></label>
        <datalist id="goal-ex">${allExNames().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <div class="row"><label class="fld grow">Weight (${wUnit()})<input class="txt" type="number" inputmode="decimal" name="weight" value="${esc(g.weight || '')}"></label>
        <label class="fld grow">Reps<input class="txt" type="number" inputmode="numeric" name="reps" value="${esc(g.reps || 1)}"></label></div>` : `
        <div class="row"><label class="fld grow">Target weight (${wUnit()})<input class="txt" type="number" inputmode="decimal" name="tw" value="${g.weightKg ? r1(kgToDisp(g.weightKg)) : ''}"></label>
        <label class="fld grow">At body fat %<input class="txt" type="number" inputmode="decimal" name="bf" value="${g.bf ?? ''}"></label></div>
        <p class="muted small">The app converts this into lean mass and fat mass targets and suggests the phases to get there.</p>`}
      <label class="fld">Deadline (optional)<input class="txt" type="date" name="deadline" value="${g.deadline || ''}" min="${today()}"></label>
      <div class="btn-row">${isNew ? '' : '<button class="btn-danger" data-k="del">Delete</button>'}<button class="primary" data-k="save">Save</button></div>`;
    w.dataset.type = type;
  };
  draw(g.type);
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'type') return draw(b.dataset.t);
    if (k === 'del') { S.goals = S.goals.filter(x => x.id !== g.id); save(); closeAllSheets(); render(); return; }
    if (k !== 'save') return;
    const v = formVals(w), type = w.dataset.type;
    let rec;
    if (type === 'strength') {
      if (!v.exercise || !num(v.weight) || !num(v.reps)) return toast('Fill in exercise, weight and reps');
      const x = exInfo(v.exercise);
      rec = { type, exercise: x ? x.n : v.exercise, weight: num(v.weight), reps: num(v.reps), deadline: v.deadline || null };
    } else {
      if (!num(v.tw) || !num(v.bf)) return toast('Fill in target weight and body fat %');
      const lw = trendWeightKg() || latestWeightKg(), lb = latestBf();
      rec = { type, weightKg: dispToKg(num(v.tw)), bf: num(v.bf), deadline: v.deadline || null,
        start: g.start || (lw && lb ? { date: today(), leanKg: lw * (1 - lb.bf / 100) } : null) };
    }
    if (isNew) S.goals.push({ id: uid(), created: today(), ...rec }); else Object.assign(g, rec);
    save(); closeAllSheets(); render(); toast('Goal saved');
  });
}

function phaseSheet() {
  const n = S.nutrition;
  const w = openSheet('Phase and rate', `
    <div class="seg">${[['bulk', 'Lean bulk'], ['maintain', 'Maintain'], ['cut', 'Cut']].map(([v, l]) => `<button data-k="ph" data-v="${v}" class="${n.phase === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label class="fld">Rate (% of bodyweight per week)<input class="txt" type="number" inputmode="decimal" step="0.05" name="rate" value="${n.ratePct}"></label>
    <p class="muted small" id="rate-hint"></p>
    <div class="btn-row"><button class="primary" data-k="save">Save</button></div>`);
  let phase = n.phase;
  const hint = () => {
    const r = num(formVals(w).rate) || 0, lw = trendWeightKg() || latestWeightKg();
    const amt = lw ? ` ≈ ${r1(kgToDisp(lw * r / 100))} ${wUnit()}/week` : '';
    $('#rate-hint', w).textContent = phase === 'maintain' ? 'Rate is ignored at maintenance.' :
      (phase === 'bulk' ? 'Lean bulk: 0.1–0.25%/week for intermediate and advanced lifters, up to 0.5% for beginners.' : 'Cut: 0.5–1%/week. Slower keeps more muscle.') + amt;
  };
  hint(); w.addEventListener('input', hint);
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'ph') { phase = b.dataset.v; $$('[data-k="ph"]', w).forEach(x => x.classList.toggle('on', x.dataset.v === phase)); hint(); return; }
    const r = num(formVals(w).rate);
    if (r == null || r < 0 || r > 1.5) return toast('Use a rate between 0 and 1.5%');
    n.phase = phase; n.ratePct = r; save(); closeSheet(); render(); toast('Updated');
  });
}

/* ---------- Weekly check-in ---------- */
function checkinSheet() {
  const d = checkinData(), tg = targets();
  let h;
  if (!d.enough) {
    h = `<p>Not enough data yet for an accurate adjustment.</p>
      <p class="muted">Needs at least 10 days of food logs and 5 weigh-ins over the last 3 weeks. So far: ${d.days} logged days, ${d.weighIns} weigh-ins.</p>
      <div class="btn-row"><button class="primary" data-k="skip">Mark checked in</button></div>`;
  } else {
    const dir = d.kgPerWeek >= 0 ? '+' : '−';
    const newT = tg ? tg.kcal + (d.next - d.cur) : null;
    h = `<div class="stat-list">
      <div class="row line"><span>Average intake</span><b>${d.avgIn.toLocaleString()} kcal</b></div>
      <div class="row line"><span>Weight change</span><b>${dir}${r1(Math.abs(kgToDisp(d.kgPerWeek)))} ${wUnit()}/week</b></div>
      <div class="row line"><span>Estimated TDEE from your data</span><b>${d.est.toLocaleString()}</b></div>
      <div class="row line"><span>Current TDEE estimate</span><b>${d.cur.toLocaleString()}</b></div>
      <div class="row line"><span>New TDEE estimate</span><b>${d.next.toLocaleString()}</b></div></div>
      ${tg ? `<p>Daily target: <b>${tg.kcal.toLocaleString()} → ${newT.toLocaleString()} kcal</b></p>` : ''}
      <p class="muted small">Changes are capped at 250 kcal per check-in and blended with your previous estimate, so one noisy week can't swing your targets.</p>
      <div class="btn-row"><button data-k="skip">Keep current</button><button class="primary" data-k="apply">Apply</button></div>`;
  }
  const w = openSheet('Weekly check-in', h);
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const before = targets();
    if (b.dataset.k === 'apply') S.nutrition.tdeeOverride = d.next;
    S.nutrition.lastCheckin = today();
    const after = targets();
    if (before && after) S.nutrition.checkins.push({ date: today(), from: before.kcal, to: after.kcal, tdee: after.tdee });
    save(); closeSheet(); render(); toast(b.dataset.k === 'apply' ? 'Targets updated' : 'Checked in');
  });
}

/* ---------- Photos ---------- */
async function storePhoto(blob, pose, date = today()) {
  const p = { id: uid(), date, pose, blob };
  await DB.photoPut(p); photos.push(p); photos.sort((a, b) => a.date < b.date ? -1 : 1);
}
function resizeToBlob(src, w0, h0, mirror) {
  const max = 1280, k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const g = c.getContext('2d');
  if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(src, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
}
function photoAddSheet() {
  let pose = 'front', facing = 'user', stream = null;
  const stop = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  const w = openSheet('Progress photo', `
    <div class="seg">${['front', 'side', 'back'].map(p => `<button data-k="pose" data-p="${p}" class="${p === pose ? 'on' : ''}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div>
    <div class="cam"><video playsinline muted autoplay></video><img class="ghost-img" alt=""><div class="cam-msg muted small"></div></div>
    <div class="btn-row"><button data-k="flip">Flip camera</button><button class="primary" data-k="snap">Take photo</button></div>
    <label class="btn-like block">Choose from library<input type="file" accept="image/*" hidden></label>`, stop);
  const video = $('video', w), ghost = $('.ghost-img', w), msg = $('.cam-msg', w);
  const setGhost = () => { const last = photos.filter(p => p.pose === pose).pop(); if (last) { ghost.src = photoURL(last); ghost.style.display = 'block'; ghost.classList.toggle('mirror', facing === 'user'); } else ghost.style.display = 'none'; };
  const startCam = async () => {
    stop();
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1706 } }, audio: false }); video.srcObject = stream; video.classList.toggle('mirror', facing === 'user'); msg.textContent = ''; }
    catch (e) { msg.textContent = 'Camera unavailable. Choose a photo from your library instead.'; }
    setGhost();
  };
  startCam();
  w.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'pose') { pose = b.dataset.p; $$('[data-k="pose"]', w).forEach(x => x.classList.toggle('on', x.dataset.p === pose)); setGhost(); }
    if (k === 'flip') { facing = facing === 'user' ? 'environment' : 'user'; startCam(); }
    if (k === 'snap') {
      if (!stream || !video.videoWidth) return toast('Camera not ready');
      const blob = await resizeToBlob(video, video.videoWidth, video.videoHeight, facing === 'user');
      await storePhoto(blob, pose); closeSheet(); render(); toast('Photo saved');
    }
  });
  $('input[type=file]', w).addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    const img = new Image(); img.src = URL.createObjectURL(f);
    await img.decode().catch(() => {});
    const blob = await resizeToBlob(img, img.naturalWidth, img.naturalHeight, false);
    URL.revokeObjectURL(img.src);
    await storePhoto(blob, pose); closeSheet(); render(); toast('Photo saved');
  });
}
function photoView(id) {
  const p = photos.find(x => x.id === id); if (!p) return;
  const w = openSheet(`${fmtDate(p.date, { month: 'short', day: 'numeric', year: 'numeric' })} · ${p.pose}`, `<img class="photo-full" src="${photoURL(p)}" alt="">
    <div class="btn-row"><button class="btn-danger" data-k="del">Delete photo</button></div>`);
  w.addEventListener('click', async ev => {
    if (!ev.target.closest('[data-k="del"]')) return;
    await DB.photoDel(id); photos = photos.filter(x => x.id !== id); closeSheet(); render();
  });
}
function photoCompare() {
  if (photos.length < 2) return toast('Add at least two photos to compare');
  let pose = photos[photos.length - 1].pose;
  const w = openSheet('Compare photos', '');
  const draw = () => {
    const list = photos.filter(p => p.pose === pose);
    const opts = sel => list.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${fmtDate(p.date, { month: 'short', day: 'numeric', year: 'numeric' })}</option>`).join('');
    const a = list[0], b = list[list.length - 1];
    $('.sheet-body', w).innerHTML = `<div class="seg">${['front', 'side', 'back'].map(p => `<button data-k="pose" data-p="${p}" class="${p === pose ? 'on' : ''}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div>
      ${list.length < 2 ? '<p class="muted">Need two photos of this pose.</p>' : `<div class="compare"><div><select class="txt" data-side="a">${opts(a.id)}</select><img id="cmp-a" src="${photoURL(a)}" alt=""></div>
      <div><select class="txt" data-side="b">${opts(b.id)}</select><img id="cmp-b" src="${photoURL(b)}" alt=""></div></div>`}`;
  };
  draw();
  w.addEventListener('click', ev => { const b = ev.target.closest('[data-k="pose"]'); if (b) { pose = b.dataset.p; draw(); } });
  w.addEventListener('change', ev => { const s = ev.target.dataset.side; if (!s) return; const p = photos.find(x => x.id === ev.target.value); $('#cmp-' + s, w).src = photoURL(p); });
}

/* ---------- Actions ---------- */
on('body-add', () => bodySheet());
on('body-list', () => bodyListSheet());
on('meas-add', () => measSheet());
on('meas-list', () => measListSheet());
on('goal-add', () => goalSheet());
on('goal-edit', el => goalSheet(S.goals.find(g => g.id === el.dataset.id)));
on('phase-edit', () => phaseSheet());
on('checkin', () => checkinSheet());
on('prog-range', el => { progRange = +el.dataset.d; render(); });
on('bf-method', el => { bfMethod = el.dataset.m; render(); });
on('photo-add', () => photoAddSheet());
on('photo-view', el => photoView(el.dataset.id));
on('photo-compare', () => photoCompare());
document.addEventListener('change', ev => { if (ev.target.dataset && ev.target.dataset.change === 'lift-sel') { liftSel = ev.target.value; render(); } });
