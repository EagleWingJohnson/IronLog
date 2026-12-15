/* Me tab: profile, nutrition settings, data, Apple Watch import, backup */
'use strict';

const EXPERIENCE = [['beginner', 'Beginner (under 1 year)'], ['intermediate', 'Intermediate (1–4 years)'], ['advanced', 'Advanced (4+ years)']];
const ACTIVITY = [[1.2, 'Sedentary (desk job, little walking)'], [1.375, 'Light (some walking, 3–4 workouts)'], [1.55, 'Moderate (on your feet, 4–5 workouts)'], [1.725, 'High (active job or 6+ workouts)'], [1.9, 'Very high (physical labor plus training)']];

function heightText() {
  const h = S.profile.heightCm; if (!h) return '–';
  if (!imperial()) return r0(h) + ' cm';
  const inch = h / 2.54; return Math.floor(inch / 12) + "' " + r0(inch % 12) + '"';
}

function renderMe() {
  const p = S.profile, n = S.nutrition, tg = targets();
  const lbm = currentLbmKg(), b = bmr();
  let h = `<div class="card"><div class="row"><b>Profile</b><button class="ghost" data-act="profile-edit">Edit</button></div>
    <div class="kv"><span>Sex</span><b>${p.sex === 'female' ? 'Female' : 'Male'}</b><span>Age</span><b>${p.age}</b><span>Height</span><b>${heightText()}</b>
    <span>Experience</span><b>${EXPERIENCE.find(e => e[0] === p.experience)[1].split(' (')[0]}</b><span>Activity</span><b>${(ACTIVITY.find(a => a[0] === p.activity) || ACTIVITY[2])[1].split(' (')[0]}</b>
    <span>Units</span><b>${imperial() ? 'lb, in' : 'kg, cm'}</b></div></div>`;

  h += `<div class="card"><div class="row"><b>Body data</b><span><button class="ghost" data-act="body-list">History</button><button class="ghost" data-act="body-add">+ Log</button></span></div>
    <div class="kv"><span>Trend weight</span><b>${fmtW(trendWeightKg())}</b><span>Body fat</span><b>${latestBf() ? r1(latestBf().bf) + '% (' + esc(latestBf().method || '') + ')' : '–'}</b>
    <span>Lean mass</span><b>${lbm ? fmtW(lbm) : '–'}</b><span>BMR</span><b>${b ? r0(b) + ' kcal' : '–'}</b></div>
    <p class="muted small">${lbm ? 'BMR uses Katch-McArdle, based on your lean mass.' : 'BMR uses Mifflin-St Jeor. Add a body fat reading to switch to the more accurate lean-mass formula.'}</p></div>`;

  h += renderPRCard(5);

  h += `<div class="card"><div class="row"><b>Nutrition targets</b><button class="ghost" data-act="nutri-edit">Edit</button></div>
    ${tg ? `<div class="kv"><span>Calories</span><b>${tg.kcal.toLocaleString()} kcal</b><span>Protein</span><b>${tg.p} g</b><span>Carbs</span><b>${tg.c} g</b><span>Fat</span><b>${tg.f} g</b>
      <span>TDEE</span><b>${tg.tdee.toLocaleString()}${n.tdeeOverride ? ' (from check-ins)' : ' (formula)'}</b><span>Phase</span><b>${n.phase === 'bulk' ? 'Lean bulk' : n.phase === 'cut' ? 'Cut' : 'Maintain'}${n.phase !== 'maintain' ? ' · ' + n.ratePct + '%/wk' : ''}</b></div>`
      : '<p class="muted">Log a weigh-in to calculate targets.</p>'}
    <button class="ghost" data-act="phase-edit">Change phase</button>${n.tdeeOverride ? '<button class="ghost" data-act="tdee-reset">Reset TDEE to formula</button>' : ''}</div>`;

  h += `<div class="card"><b>Apple Watch data</b><p class="muted small">Bring in steps and active calories from Apple Health with a free iOS Shortcut that copies them to your clipboard.</p>
    <div class="btn-row"><button data-act="watch-help">How to set it up</button><button class="primary" data-act="watch-paste">Paste data</button></div></div>`;

  h += `<div class="card"><b>Settings</b>
    <div class="row line"><span>Appearance</span><select class="txt narrow" data-change="theme">${[['auto', 'Match iPhone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<option value="${v}" ${p.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="row line"><span>USDA API key</span><button class="ghost" data-act="usda-key">${S.usdaKey && S.usdaKey !== 'DEMO_KEY' ? 'Saved' : 'Using demo key'}</button></div>
    <div class="row line"><span>Training settings</span><button class="ghost" data-act="train-settings">Open</button></div></div>`;

  h += `<div class="card"><b>Backup</b><p class="muted small">Everything is stored only on this iPhone. Export a backup every week or two and keep it in Files or iCloud Drive.</p>
    <label class="check-row"><input type="checkbox" id="bk-photos"><span>Include progress photos (larger file)</span></label>
    <div class="btn-row"><button data-act="export">Export</button><button data-act="import">Import</button></div></div>
    <div class="card"><button class="block btn-danger" data-act="reset">Erase all data</button></div>
    <p class="muted small center">IronLog ${APP_VERSION}</p>`;
  return h;
}

function profileSheet(first) {
  const p = S.profile;
  const inch = p.heightCm / 2.54;
  const w = openSheet(first ? 'Set up your profile' : 'Profile', `
    <label class="fld">Units<select name="units"><option value="imperial" ${imperial() ? 'selected' : ''}>Pounds and inches</option><option value="metric" ${!imperial() ? 'selected' : ''}>Kilograms and centimeters</option></select></label>
    <div class="row"><label class="fld grow">Sex<select name="sex"><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></label>
    <label class="fld grow">Age<input class="txt" type="number" inputmode="numeric" name="age" value="${p.age}"></label></div>
    <div class="row" id="h-imp"><label class="fld grow">Height (ft)<input class="txt" type="number" inputmode="numeric" name="ft" value="${Math.floor(inch / 12)}"></label><label class="fld grow">(in)<input class="txt" type="number" inputmode="decimal" name="in" value="${r0(inch % 12)}"></label></div>
    <label class="fld" id="h-met">Height (cm)<input class="txt" type="number" inputmode="decimal" name="cm" value="${r0(p.heightCm)}"></label>
    <label class="fld">Training experience<select name="exp">${EXPERIENCE.map(([v, l]) => `<option value="${v}" ${p.experience === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="fld">Daily activity (outside of lifting counts too)<select name="act">${ACTIVITY.map(([v, l]) => `<option value="${v}" ${p.activity === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${first ? `<label class="fld">Current weight<input class="txt" type="number" inputmode="decimal" name="w" placeholder="Optional"></label>
      <label class="fld">Body fat % (if you know it)<input class="txt" type="number" inputmode="decimal" name="bf" placeholder="Optional"></label>` : ''}
    <div class="btn-row"><button class="primary" data-k="save">Save</button></div>`);
  const sync = () => { const imp = formVals(w).units === 'imperial'; $('#h-imp', w).style.display = imp ? '' : 'none'; $('#h-met', w).style.display = imp ? 'none' : ''; if (first) $('input[name=w]', w).placeholder = 'Optional, in ' + (imp ? 'lb' : 'kg'); };
  sync(); w.addEventListener('change', sync);
  w.addEventListener('click', ev => {
    if (!ev.target.closest('[data-k="save"]')) return;
    const v = formVals(w);
    p.units = v.units; p.sex = v.sex; p.age = clamp(num(v.age) || 30, 13, 100);
    p.heightCm = v.units === 'imperial' ? ((num(v.ft) || 0) * 12 + (num(v.in) || 0)) * 2.54 : (num(v.cm) || p.heightCm);
    p.experience = v.exp; p.activity = +v.act; p.onboarded = true;
    if (first && (num(v.w) || num(v.bf))) S.body.push({ id: uid(), date: today(), weightKg: dispToKg(num(v.w)), bf: num(v.bf), lbmKg: null, method: num(v.bf) != null ? 'Visual estimate' : null });
    save(); closeSheet(); render(); toast('Profile saved');
    if (first) setTimeout(() => prSheet(true), 300);
  });
}

function nutritionSheet() {
  const n = S.nutrition;
  const w = openSheet('Nutrition targets', `
    <label class="fld">Protein (g per lb of lean mass)<input class="txt" type="number" inputmode="decimal" step="0.05" name="p" value="${n.proteinPerLbLbm}"></label>
    <p class="muted small">1.0 is a solid default. 1.1–1.2 helps hold muscle on a cut.</p>
    <label class="fld">Fat (% of calories)<input class="txt" type="number" inputmode="numeric" name="f" value="${n.fatPct}"></label>
    <p class="muted small">Carbs fill the remaining calories. Fat never drops below about 0.6 g per kg of bodyweight.</p>
    <div class="btn-row"><button class="primary" data-k="save">Save</button></div>`);
  w.addEventListener('click', ev => {
    if (!ev.target.closest('[data-k="save"]')) return;
    const v = formVals(w);
    n.proteinPerLbLbm = clamp(num(v.p) || 1, 0.6, 1.6); n.fatPct = clamp(num(v.f) || 25, 15, 45);
    save(); closeSheet(); render(); toast('Saved');
  });
}

/* ---------- Apple Watch via Shortcuts + clipboard ---------- */
function parseWatch(text) {
  const t = String(text || '');
  if (!/ironlog/i.test(t)) return null;
  const get = k => { const m = t.match(new RegExp(k + '\\s*[=:]\\s*([\\d.,]+)', 'i')); return m ? +m[1].replace(/,/g, '') : null; };
  const dm = t.match(/date\s*[=:]\s*(\d{4}-\d{2}-\d{2})/i);
  return { date: dm ? dm[1] : today(), steps: get('steps'), kcal: get('kcal'), weight: get('weight') };
}
function applyWatch(d) {
  if (!d || (d.steps == null && d.kcal == null && d.weight == null)) return false;
  const a = S.activity[d.date] = S.activity[d.date] || {};
  if (d.steps != null) a.steps = r0(d.steps);
  if (d.kcal != null) a.kcal = r0(d.kcal);
  if (d.weight) {
    const exists = S.body.some(b => b.date === d.date && b.weightKg);
    if (!exists) S.body.push({ id: uid(), date: d.date, weightKg: dispToKg(d.weight), bf: null, lbmKg: null, method: null });
  }
  save(); return true;
}
async function watchPaste() {
  let text = null;
  try { text = await navigator.clipboard.readText(); } catch (e) {}
  const d = parseWatch(text);
  if (applyWatch(d)) { render(); toast(`Synced${d.steps != null ? ' · ' + r0(d.steps).toLocaleString() + ' steps' : ''}`); return; }
  const w = openSheet('Paste Watch data', `<p class="muted small">Run your IronLog shortcut, then paste the copied text here.</p>
    <textarea class="txt" name="t" rows="3" placeholder="ironlog steps=9412 kcal=610"></textarea>
    <div class="btn-row"><button class="primary" data-k="ok">Import</button></div>`);
  w.addEventListener('click', ev => {
    if (!ev.target.closest('[data-k="ok"]')) return;
    const d2 = parseWatch(formVals(w).t);
    if (!applyWatch(d2)) return toast("That text doesn't look like IronLog data");
    closeSheet(); render(); toast('Synced');
  });
}
function watchHelp() {
  openSheet('Apple Watch shortcut', `<ol class="steps">
    <li>Open the <b>Shortcuts</b> app and create a new shortcut named <b>IronLog sync</b>.</li>
    <li>Add <b>Find Health Samples</b>: type <b>Steps</b>, start date <b>is today</b>. Then add <b>Calculate Statistics</b> set to <b>Sum</b>, and <b>Set Variable</b> named <b>Steps</b>.</li>
    <li>Repeat with type <b>Active Energy</b> and a variable named <b>Kcal</b>.</li>
    <li>Add a <b>Text</b> action containing:<br><code>ironlog steps=[Steps] kcal=[Kcal]</code><br>Insert the variables where the brackets are.</li>
    <li>Add <b>Copy to Clipboard</b>.</li>
    <li>Run the shortcut, open IronLog, and tap <b>Paste data</b> on Today or here.</li></ol>
    <p class="muted small">Optional: add <code>weight=[Weight]</code> from a Body Mass sample in your app's units. Action names can differ slightly between iOS versions. Treat Watch calorie numbers as rough; your calorie targets come from food logs and your weight trend.</p>`);
}

function usdaSheet() {
  const w = openSheet('USDA API key', `<p class="muted small">Food search uses USDA FoodData Central's shared demo key, which has low limits. A free personal key from api.data.gov removes them.</p>
    <label class="fld">API key<input class="txt" name="k" value="${esc(S.usdaKey === 'DEMO_KEY' ? '' : S.usdaKey)}" autocomplete="off" autocapitalize="off"></label>
    <div class="btn-row"><button class="primary" data-k="ok">Save</button></div>`);
  w.addEventListener('click', ev => {
    if (!ev.target.closest('[data-k="ok"]')) return;
    S.usdaKey = formVals(w).k || 'DEMO_KEY'; save(); closeSheet(); render(); toast('Saved');
  });
}

/* ---------- Backup ---------- */
const blobToDataURL = b => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });

async function exportData() {
  const withPhotos = $('#bk-photos') && $('#bk-photos').checked;
  const out = { app: 'ironlog', version: APP_VERSION, exported: new Date().toISOString(), state: S };
  if (withPhotos) {
    const ps = await DB.photoAll();
    out.photos = await Promise.all(ps.map(async p => ({ id: p.id, date: p.date, pose: p.pose, data: await blobToDataURL(p.blob) })));
  }
  const name = `ironlog-backup-${today()}.json`;
  const file = new File([JSON.stringify(out)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function importFile(f) {
  try {
    const d = JSON.parse(await f.text());
    const st = d.state || d;
    if (!st || !Array.isArray(st.workouts) || !st.profile) {
      if (Array.isArray(d.workouts)) { // backup from the first prototype
        if (!await confirmSheet('Import workouts?', `Adds ${d.workouts.length} workouts from the prototype backup.`, 'Import')) return;
        d.workouts.forEach(w => S.workouts.push({ ...w, exercises: w.exercises.map(e => ({ name: e.name, sets: e.sets.map(s => ({ w: s.w, r: s.r, rir: s.rir })) })) }));
        save(); render(); return toast('Workouts imported');
      }
      throw new Error('bad');
    }
    if (!await confirmSheet('Restore backup?', `This replaces everything on this phone with the backup (${st.workouts.length} workouts${d.photos ? `, ${d.photos.length} photos` : ''}).`, 'Restore', true)) return;
    S = mergeDefaults(st); await saveNow();
    if (d.photos) {
      await DB.photoClear();
      for (const p of d.photos) { const blob = await (await fetch(p.data)).blob(); await DB.photoPut({ id: p.id, date: p.date, pose: p.pose, blob }); }
    }
    await loadPhotos(); applyTheme(); render(); toast('Backup restored');
  } catch (e) { toast("That file isn't a valid IronLog backup"); }
}

/* ---------- Actions ---------- */
on('profile-edit', () => profileSheet(false));
on('onboard', () => profileSheet(true));
on('nutri-edit', () => nutritionSheet());
on('tdee-reset', () => { S.nutrition.tdeeOverride = null; save(); render(); toast('Using formula TDEE'); });
on('watch-help', () => watchHelp());
on('watch-paste', () => watchPaste());
on('usda-key', () => usdaSheet());
on('export', () => exportData());
on('import', () => $('#file').click());
on('reset', async () => {
  if (!await confirmSheet('Erase all data?', 'Every workout, food log, body entry and photo on this phone will be deleted. Export a backup first if you want to keep anything.', 'Erase everything', true)) return;
  S = defaultState(); await saveNow(); await DB.photoClear(); photos = []; applyTheme(); render(); toast('All data erased');
});
document.addEventListener('change', ev => {
  if (ev.target.dataset && ev.target.dataset.change === 'theme') { S.profile.theme = ev.target.value; save(); applyTheme(); }
});
