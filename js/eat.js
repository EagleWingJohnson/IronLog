/* Eat tab: targets, food log, search, barcode, custom foods, saved meals, meal planner */
'use strict';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
let eatDate = null;
const eatDay = () => eatDate || today();

const macroCalc = (food, g) => ({ kcal: food.per100.kcal * g / 100, p: food.per100.p * g / 100, c: food.per100.c * g / 100, f: food.per100.f * g / 100 });

function upsertFood(food) {
  // Re-use an existing food with the same barcode or source id
  const existing = Object.values(S.foods).find(f => (food.code && f.code === food.code) || (food.srcId && f.srcId === food.srcId));
  if (existing) { Object.assign(existing, food, { id: existing.id }); return existing; }
  food.id = food.id || uid(); S.foods[food.id] = food; return food;
}
function touchRecent(id) { S.recentFoods = [id, ...S.recentFoods.filter(x => x !== id)].slice(0, 60); }

function logFood(food, grams, meal, day = eatDay()) {
  food = upsertFood(food); touchRecent(food.id);
  const m = macroCalc(food, grams);
  (S.log[day] = S.log[day] || []).push({ id: uid(), meal, foodId: food.id, name: food.name + (food.brand ? ` (${food.brand})` : ''), grams: r1(grams), kcal: r1(m.kcal), p: r1(m.p), c: r1(m.c), f: r1(m.f) });
  save();
}

/* ---------- Render ---------- */
function renderEat() {
  const k = eatDay(), tg = targets(), tot = dayTotals(k);
  const label = k === today() ? 'Today' : k === addDays(today(), -1) ? 'Yesterday' : fmtDate(k, { weekday: 'short', month: 'short', day: 'numeric' });
  let h = `<div class="date-nav"><button class="icon-btn" data-act="eat-day" data-d="-1" aria-label="Previous day">‹</button><b>${label}</b>
    <button class="icon-btn" data-act="eat-day" data-d="1" aria-label="Next day" ${k >= today() ? 'disabled' : ''}>›</button></div>`;
  if (tg) {
    const left = tg.kcal - tot.kcal;
    h += `<div class="card"><div class="row"><div><div class="big">${r0(Math.abs(left)).toLocaleString()}</div><div class="muted small">kcal ${left >= 0 ? 'left' : 'over'} · ${r0(tot.kcal)} of ${tg.kcal}</div></div>
      <div class="muted small right">${S.nutrition.phase === 'bulk' ? 'Lean bulk' : S.nutrition.phase === 'cut' ? 'Cut' : 'Maintenance'}<br>TDEE ≈ ${tg.tdee}</div></div>
      ${bar(tot.kcal / tg.kcal * 100, tot.kcal > tg.kcal * 1.05 ? 'hi' : '')}
      <div class="macro-grid">${[['Protein', 'p'], ['Carbs', 'c'], ['Fat', 'f']].map(([n, m]) => `<div><div class="small muted">${n}</div><b>${r0(tot[m])}</b><span class="muted small"> / ${tg[m]} g</span>${bar(tot[m] / tg[m] * 100, 'm-' + m)}</div>`).join('')}</div></div>`;
  } else h += `<div class="card"><b>Set up your targets</b><p class="muted">Add your profile and a weigh-in, and the app works out your calories and macros.</p><button class="primary" data-act="go" data-tab="me">Open profile</button></div>`;

  h += `<div class="quick-row"><button data-act="food-add" data-meal="${defaultMeal()}">Search</button><button data-act="scan" data-meal="${defaultMeal()}">Scan barcode</button><button data-act="meal-plan">Meal plan</button></div>`;

  const L = S.log[k] || [];
  for (const meal of MEALS) {
    const items = L.filter(e => e.meal === meal);
    const mt = items.reduce((a, e) => a + e.kcal, 0);
    h += `<div class="card meal"><div class="row"><b>${meal}</b><span><span class="muted small">${r0(mt)} kcal</span>
      <button class="icon-btn" data-act="meal-menu" data-meal="${meal}" aria-label="${meal} options">•••</button></span></div>`;
    for (const e of items) h += `<div class="entry" data-act="entry-edit" data-id="${e.id}"><div class="grow"><div>${esc(e.name)}</div><div class="muted small">${r0(e.grams)} g · P ${r0(e.p)} · C ${r0(e.c)} · F ${r0(e.f)}</div></div><b>${r0(e.kcal)}</b></div>`;
    h += `<button class="ghost" data-act="food-add" data-meal="${meal}">+ Add food</button></div>`;
  }
  return h;
}
function defaultMeal() { const hr = new Date().getHours(); return hr < 10 ? 'Breakfast' : hr < 14 ? 'Lunch' : hr < 17 ? 'Snacks' : 'Dinner'; }

/* ---------- Add food sheet ---------- */
function foodRow(f, extra = '') {
  const per = f.servings && f.servings[0] ? f.servings[0] : null;
  const k = per ? r0(f.per100.kcal * per.g / 100) + ' kcal / ' + esc(per.label) : r0(f.per100.kcal) + ' kcal / 100 g';
  return `<div class="entry" data-k="pick" ${extra}><div class="grow"><div>${esc(f.name)}</div><div class="muted small">${f.brand ? esc(f.brand) + ' · ' : ''}${k}</div></div><span class="src">${esc(f.source || '')}</span></div>`;
}

function foodAddSheet(meal) {
  let results = [], mode = 'recent';
  const w = openSheet('Add to ' + meal, `
    <div class="seg"><button data-k="mode" data-m="recent" class="on">Recent</button><button data-k="mode" data-m="search">Search</button><button data-k="mode" data-m="meals">Meals</button><button data-k="mode" data-m="quick">Quick add</button></div>
    <div id="fa-body"></div>
    <div class="btn-row"><button data-k="scan">Scan barcode</button><button data-k="create">Create food</button></div>`);
  const body = $('#fa-body', w);
  const draw = () => {
    $$('.seg button', w).forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    if (mode === 'recent') {
      const list = S.recentFoods.map(id => S.foods[id]).filter(Boolean);
      results = list;
      body.innerHTML = list.length ? list.map((f, i) => foodRow(f, `data-i="${i}"`)).join('') : '<p class="muted">Foods you log show up here.</p>';
    } else if (mode === 'search') {
      body.innerHTML = `<form id="fa-form" class="row"><input class="txt grow" name="q" placeholder="Chicken breast, oats, Greek yogurt" autocomplete="off" enterkeyhint="search"><button class="primary">Go</button></form><div id="fa-res"></div>`;
      $('#fa-form', w).addEventListener('submit', ev => { ev.preventDefault(); runSearch(formVals(w).q); });
      setTimeout(() => $('input[name=q]', w).focus(), 50);
    } else if (mode === 'meals') {
      body.innerHTML = S.meals.length ? S.meals.map((m, i) => {
        const t = m.items.reduce((a, it) => a + (S.foods[it.foodId] ? S.foods[it.foodId].per100.kcal * it.grams / 100 : 0), 0);
        return `<div class="entry" data-k="meal" data-i="${i}"><div class="grow"><div>${esc(m.name)}</div><div class="muted small">${m.items.length} items · ${r0(t)} kcal</div></div><button class="icon-btn" data-k="meal-del" data-i="${i}" aria-label="Delete meal">✕</button></div>`;
      }).join('') : '<p class="muted">Save a meal from a meal\'s ••• menu to reuse it here.</p>';
    } else if (mode === 'quick') {
      body.innerHTML = `<label class="fld">Name<input class="txt" name="name" placeholder="Restaurant meal"></label>
        <div class="grid4">${[['kcal', 'Calories'], ['p', 'Protein g'], ['c', 'Carbs g'], ['f', 'Fat g']].map(([n, l]) => `<label class="fld">${l}<input class="txt" type="number" inputmode="decimal" name="${n}"></label>`).join('')}</div>
        <button class="primary block" data-k="quick-save">Add</button>`;
    }
  };
  async function runSearch(q) {
    if (!q) return;
    const res = $('#fa-res', w);
    const ql = q.toLowerCase();
    const local = Object.values(S.foods).filter(f => (f.name + ' ' + (f.brand || '')).toLowerCase().includes(ql));
    results = local.slice();
    res.innerHTML = (local.length ? local.map((f, i) => foodRow(f, `data-i="${i}"`)).join('') : '') + '<p class="muted small" id="fa-loading">Searching food databases…</p>';
    const [usda, off] = await Promise.all([searchUSDA(q).catch(() => []), searchOFF(q).catch(() => [])]);
    if (!w.isConnected) return;
    results = local.concat(usda, off);
    res.innerHTML = results.length ? results.map((f, i) => foodRow(f, `data-i="${i}"`)).join('') : '<p class="muted">No results. Try a simpler search, or create the food.</p>';
  }
  draw();
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'mode') { mode = b.dataset.m; draw(); }
    if (k === 'pick') amountSheet(results[+b.dataset.i], meal);
    if (k === 'scan') { closeSheet(); scanSheet(meal); }
    if (k === 'create') createFoodSheet(meal);
    if (k === 'meal-del') { ev.stopPropagation(); S.meals.splice(+b.dataset.i, 1); save(); draw(); return; }
    if (k === 'meal') {
      const m = S.meals[+b.dataset.i];
      m.items.forEach(it => { const f = S.foods[it.foodId]; if (f) logFood(f, it.grams, meal); });
      closeAllSheets(); render(); toast(`${m.name} added`);
    }
    if (k === 'quick-save') {
      const v = formVals(w);
      if (!num(v.kcal) && !num(v.p) && !num(v.c) && !num(v.f)) return toast('Enter calories or macros');
      const p = num(v.p) || 0, c = num(v.c) || 0, f = num(v.f) || 0;
      const kcal = num(v.kcal) || (p * 4 + c * 4 + f * 9);
      (S.log[eatDay()] = S.log[eatDay()] || []).push({ id: uid(), meal, foodId: null, name: v.name || 'Quick add', grams: 0, kcal, p, c, f });
      save(); closeAllSheets(); render(); toast('Added');
    }
  });
}

function amountSheet(food, meal, entry) {
  const servings = [...(food.servings || []), { label: '100 g', g: 100 }, { label: 'gram', g: 1 }];
  const hasServ = food.servings && food.servings.length;
  const defS = entry || !hasServ ? servings.length - 1 : 0;
  const defQ = entry ? entry.grams : hasServ ? 1 : 100;
  const w = openSheet(food.name, `
    ${food.brand ? `<p class="muted">${esc(food.brand)}</p>` : ''}
    <div class="row"><label class="fld" style="width:110px">Amount<input class="txt" type="number" inputmode="decimal" name="q" value="${defQ}"></label>
    <label class="fld grow">Unit<select name="s">${servings.map((s, i) => `<option value="${i}" ${i === defS ? 'selected' : ''}>${esc(s.label)}${s.g !== 1 && s.g !== 100 ? ` (${r0(s.g)} g)` : ''}</option>`).join('')}</select></label></div>
    ${entry ? '' : `<label class="fld">Meal<select name="meal">${MEALS.map(m => `<option ${m === meal ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`}
    <div id="am-prev" class="macro-prev"></div>
    <div class="btn-row">${entry ? '<button class="btn-danger" data-k="del">Delete</button>' : ''}<button class="primary" data-k="ok">${entry ? 'Save' : 'Add'}</button></div>`);
  const grams = () => { const v = formVals(w); return (num(v.q) || 0) * servings[+v.s].g; };
  const prev = () => { const m = macroCalc(food, grams()); $('#am-prev', w).innerHTML = `<b>${r0(m.kcal)} kcal</b><span>P ${r1(m.p)} g</span><span>C ${r1(m.c)} g</span><span>F ${r1(m.f)} g</span>`; };
  w.addEventListener('input', prev); w.addEventListener('change', prev); prev();
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const L = S.log[eatDay()] || [];
    if (b.dataset.k === 'del') { S.log[eatDay()] = L.filter(e => e.id !== entry.id); save(); closeAllSheets(); render(); return; }
    const g = grams(); if (!(g > 0)) return toast('Enter an amount');
    if (entry) { const m = macroCalc(food, g); Object.assign(entry, { grams: r1(g), kcal: r1(m.kcal), p: r1(m.p), c: r1(m.c), f: r1(m.f) }); save(); }
    else logFood(food, g, formVals(w).meal || meal);
    closeAllSheets(); render(); toast(entry ? 'Updated' : 'Added');
  });
}

function createFoodSheet(meal, code) {
  const w = openSheet('Create food', `
    ${code ? `<p class="muted small">Barcode ${esc(code)} wasn't found. Enter it from the label once and it's saved for next time.</p>` : ''}
    <label class="fld">Name<input class="txt" name="name"></label>
    <label class="fld">Brand (optional)<input class="txt" name="brand"></label>
    <div class="row"><label class="fld grow">Serving name<input class="txt" name="sl" placeholder="1 scoop"></label><label class="fld" style="width:120px">Serving (g)<input class="txt" type="number" inputmode="decimal" name="sg"></label></div>
    <div class="fld">Nutrition per serving</div>
    <div class="grid4">${[['kcal', 'Calories'], ['p', 'Protein g'], ['c', 'Carbs g'], ['f', 'Fat g']].map(([n, l]) => `<label class="fld">${l}<input class="txt" type="number" inputmode="decimal" name="${n}"></label>`).join('')}</div>
    <div class="btn-row"><button class="primary" data-k="save">Save${meal ? ' and add' : ''}</button></div>`);
  w.addEventListener('click', ev => {
    if (!ev.target.closest('[data-k="save"]')) return;
    const v = formVals(w), g = num(v.sg);
    if (!v.name) return toast('Enter a name');
    if (!g) return toast('Enter the serving size in grams');
    const p = num(v.p) || 0, c = num(v.c) || 0, f = num(v.f) || 0, kcal = num(v.kcal) ?? (p * 4 + c * 4 + f * 9);
    const k = 100 / g;
    const food = upsertFood({ name: v.name, brand: v.brand, code: code || null, source: 'Mine', per100: { kcal: kcal * k, p: p * k, c: c * k, f: f * k }, servings: [{ label: v.sl || 'serving', g }] });
    touchRecent(food.id); save();
    closeSheet();
    if (meal) amountSheet(food, meal); else toast('Food saved');
  });
}

/* ---------- Food databases ---------- */
async function searchOFF(q) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=code,product_name,brands,nutriments,serving_size,serving_quantity`;
  const r = await fetch(url); if (!r.ok) return [];
  const d = await r.json();
  return (d.products || []).map(offToFood).filter(Boolean);
}
function offToFood(p) {
  const n = p.nutriments || {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  if (!p.product_name || kcal == null) return null;
  const servings = p.serving_quantity && +p.serving_quantity > 0 ? [{ label: p.serving_size || 'serving', g: +p.serving_quantity }] : [];
  return { name: p.product_name, brand: (p.brands || '').split(',')[0].trim(), code: p.code, source: 'OFF',
    per100: { kcal: +kcal || 0, p: +n.proteins_100g || 0, c: +n.carbohydrates_100g || 0, f: +n.fat_100g || 0 }, servings };
}
async function lookupBarcode(code) {
  const local = Object.values(S.foods).find(f => f.code === code);
  if (local) return local;
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,brands,nutriments,serving_size,serving_quantity`);
  if (!r.ok) return null;
  const d = await r.json();
  return d.status === 1 && d.product ? offToFood({ ...d.product, code }) : null;
}
async function searchUSDA(q) {
  const key = S.usdaKey || 'DEMO_KEY';
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(q)}&pageSize=20&dataType=${encodeURIComponent('Foundation,SR Legacy')}`;
  const r = await fetch(url); if (!r.ok) return [];
  const d = await r.json();
  return (d.foods || []).map(f => {
    const n = {}; (f.foodNutrients || []).forEach(x => n[x.nutrientNumber] = x.value);
    const p = n['203'] || 0, fat = n['204'] || 0, c = n['205'] || 0;
    const kcal = n['208'] ?? n['957'] ?? n['958'] ?? (p * 4 + c * 4 + fat * 9);
    return { name: f.description.charAt(0) + f.description.slice(1).toLowerCase(), brand: '', srcId: 'usda-' + f.fdcId, source: 'USDA', per100: { kcal, p, c, f: fat }, servings: [] };
  });
}

/* ---------- Barcode scanner ---------- */
let scanner = null;
async function stopScanner() { if (scanner) { try { await scanner.stop(); } catch (e) {} try { scanner.clear(); } catch (e) {} scanner = null; } }
function scanSheet(meal) {
  const w = openSheet('Scan barcode', `<div id="reader" class="reader"></div><p class="muted small center" id="scan-msg">Point the camera at the barcode</p>
    <div class="btn-row"><button data-k="manual">Type barcode</button></div>`, () => stopScanner());
  if (typeof Html5Qrcode === 'undefined') { $('#scan-msg', w).textContent = "Scanner couldn't load."; return; }
  const F = Html5QrcodeSupportedFormats;
  scanner = new Html5Qrcode('reader', { formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E], verbose: false });
  let handled = false;
  const found = async code => {
    if (handled) return; handled = true;
    await stopScanner();
    $('#scan-msg', w).textContent = 'Looking up ' + code + '…';
    let food = null;
    try { food = await lookupBarcode(code); } catch (e) { toast('No connection. Enter the food manually.'); }
    closeSheet();
    if (food) amountSheet(food, meal); else createFoodSheet(meal, code);
  };
  scanner.start({ facingMode: 'environment' }, { fps: 12, qrbox: (vw, vh) => ({ width: Math.floor(vw * 0.85), height: Math.floor(Math.min(vh, vw) * 0.45) }), aspectRatio: 1.333 }, found, () => {})
    .catch(() => { $('#scan-msg', w).textContent = 'Camera unavailable. Allow camera access in Settings, or type the barcode.'; });
  w.addEventListener('click', ev => {
    if (!ev.target.closest('[data-k="manual"]')) return;
    const msg = $('#scan-msg', w);
    msg.innerHTML = `<form id="bc-form" class="row"><input class="txt grow" name="bc" inputmode="numeric" placeholder="Barcode number"><button class="primary">Look up</button></form>`;
    $('#bc-form', w).addEventListener('submit', e => { e.preventDefault(); const c = formVals(w).bc; if (c) found(c); });
  });
}

/* ---------- Meal menu, entries ---------- */
function mealMenu(meal) {
  const items = (S.log[eatDay()] || []).filter(e => e.meal === meal);
  const w = openSheet(meal, `<div class="btn-col">
    <button data-k="copy">Copy ${meal.toLowerCase()} from the previous day</button>
    <button data-k="save" ${items.length ? '' : 'disabled'}>Save as a reusable meal</button>
    <button class="btn-danger" data-k="clear" ${items.length ? '' : 'disabled'}>Clear ${meal.toLowerCase()}</button></div>`);
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'copy') {
      const prev = (S.log[addDays(eatDay(), -1)] || []).filter(e => e.meal === meal);
      if (!prev.length) return toast('Nothing logged for that meal the day before');
      (S.log[eatDay()] = S.log[eatDay()] || []).push(...prev.map(e => ({ ...e, id: uid() })));
      save(); closeSheet(); render(); toast('Copied');
    }
    if (k === 'save') {
      const def = meal + ' ' + fmtDate(eatDay());
      $('.sheet-body', w).innerHTML = `<label class="fld">Meal name<input class="txt" name="n" value="${esc(def)}"></label><div class="btn-row"><button class="primary" data-k="save2">Save meal</button></div>`;
    }
    if (k === 'save2') {
      const n = formVals(w).n || meal;
      S.meals.push({ id: uid(), name: n, items: items.filter(e => e.foodId).map(e => ({ foodId: e.foodId, grams: e.grams })) });
      save(); closeSheet(); toast('Meal saved');
    }
    if (k === 'clear') { S.log[eatDay()] = (S.log[eatDay()] || []).filter(e => e.meal !== meal); save(); closeSheet(); render(); }
  });
}
function editEntry(id) {
  const e = (S.log[eatDay()] || []).find(x => x.id === id); if (!e) return;
  const food = e.foodId && S.foods[e.foodId];
  if (food) return amountSheet(food, e.meal, e);
  confirmSheet('Delete entry?', `${e.name} · ${r0(e.kcal)} kcal`, 'Delete', true).then(ok => {
    if (ok) { S.log[eatDay()] = S.log[eatDay()].filter(x => x.id !== id); save(); render(); }
  });
}

/* ---------- Meal planner ---------- */
function foodClass(f) {
  const k = f.per100.kcal || 1;
  const ps = f.per100.p * 4 / k, cs = f.per100.c * 4 / k, fs = f.per100.f * 9 / k;
  if (ps >= 0.4) return 'protein';
  if (cs >= 0.5 && ps < 0.3) return 'carb';
  if (fs >= 0.6) return 'fat';
  if (k < 60) return 'veg';
  return 'mixed';
}
/* Non-negative least squares by coordinate descent: grams for foods to hit [p,c,f] */
function solveGrams(foods, t) {
  const A = foods.map(f => [f.per100.p / 100, f.per100.c / 100, f.per100.f / 100]);
  const wts = [1 / Math.max(t[0], 1), 1 / Math.max(t[1], 1), 1 / Math.max(t[2], 1)];
  const x = foods.map(() => 100);
  for (let it = 0; it < 300; it++) {
    for (let j = 0; j < x.length; j++) {
      let num = 0, den = 0;
      for (let m = 0; m < 3; m++) {
        let r = t[m]; for (let k = 0; k < x.length; k++) if (k !== j) r -= A[k][m] * x[k];
        num += wts[m] ** 2 * A[j][m] * r; den += wts[m] ** 2 * A[j][m] ** 2;
      }
      x[j] = den ? clamp(num / den, 0, 600) : 0;
    }
  }
  return x.map(v => Math.round(v / 5) * 5);
}
const pick = (arr, avoid) => { const a = arr.filter(x => !avoid.has(x.id)); const src = a.length ? a : arr; return src[Math.floor(Math.random() * src.length)]; };

function makePlan(tg) {
  const pool = Object.values(S.foods).filter(f => f.per100 && f.per100.kcal > 0);
  const by = { protein: [], carb: [], fat: [], veg: [], mixed: [] };
  pool.forEach(f => by[foodClass(f)].push(f));
  if (!by.protein.length || !by.carb.length) return null;
  const split = { Breakfast: 0.25, Lunch: 0.3, Dinner: 0.3, Snacks: 0.15 };
  const used = new Set(), plan = [];
  for (const meal of MEALS) {
    const share = split[meal];
    const t = [tg.p * share, tg.c * share, tg.f * share];
    const items = [];
    if (by.veg.length && (meal === 'Lunch' || meal === 'Dinner')) {
      const v = pick(by.veg, used); used.add(v.id); items.push({ food: v, grams: 150 });
      const m = macroCalc(v, 150); t[0] = Math.max(0, t[0] - m.p); t[1] = Math.max(0, t[1] - m.c); t[2] = Math.max(0, t[2] - m.f);
    }
    const foods = [pick(by.protein, used), pick(by.carb, used)];
    if (by.fat.length && meal !== 'Snacks') foods.push(pick(by.fat, used));
    foods.forEach(f => used.add(f.id));
    const g = solveGrams(foods, t);
    items.unshift(...foods.map((f, i) => ({ food: f, grams: g[i] })).filter(x => x.grams >= 5));
    plan.push({ meal, items });
  }
  return plan;
}

function mealPlanSheet() {
  const tg = targets();
  if (!tg) return toast('Set up your profile and weigh-in first');
  let plan = makePlan(tg);
  const w = openSheet('Meal plan', '');
  const draw = () => {
    const body = $('.sheet-body', w);
    if (!plan) {
      body.innerHTML = `<p>The planner builds days from foods you've logged or created.</p><p class="muted">Log or create at least one high-protein food (chicken, Greek yogurt, whey) and one carb source (rice, oats, potatoes). Fat sources and vegetables are used when available.</p>`;
      return;
    }
    let tot = { kcal: 0, p: 0, c: 0, f: 0 };
    let h = '';
    for (const m of plan) {
      h += `<div class="plan-meal"><b>${m.meal}</b>`;
      for (const it of m.items) { const x = macroCalc(it.food, it.grams); tot.kcal += x.kcal; tot.p += x.p; tot.c += x.c; tot.f += x.f; h += `<div class="row small"><span>${esc(it.food.name)}</span><span class="muted">${it.grams} g · ${r0(x.kcal)} kcal</span></div>`; }
      h += '</div>';
    }
    body.innerHTML = `<div class="macro-prev"><b>${r0(tot.kcal)} / ${tg.kcal} kcal</b><span>P ${r0(tot.p)}/${tg.p}</span><span>C ${r0(tot.c)}/${tg.c}</span><span>F ${r0(tot.f)}/${tg.f}</span></div>${h}
      <div class="btn-col"><button data-k="regen">Regenerate</button><button class="primary" data-k="log">Log this plan for ${eatDay() === today() ? 'today' : fmtDate(eatDay())}</button><button data-k="grocery">7-day grocery list</button></div>`;
  };
  draw();
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'regen') { plan = makePlan(tg); draw(); }
    if (k === 'log') { plan.forEach(m => m.items.forEach(it => logFood(it.food, it.grams, m.meal))); closeSheet(); render(); toast('Plan logged'); }
    if (k === 'grocery') {
      const sum = {};
      for (let d = 0; d < 7; d++) { const p = d === 0 ? plan : makePlan(tg); p.forEach(m => m.items.forEach(it => { sum[it.food.id] = (sum[it.food.id] || 0) + it.grams; })); }
      const rows = Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([id, g]) => {
        const f = S.foods[id], s = f.servings && f.servings[0];
        return `<label class="check-row"><input type="checkbox"><span class="grow">${esc(f.name)}</span><span class="muted">${g >= 1000 ? r1(g / 1000) + ' kg' : r0(g) + ' g'}${s ? ` · ~${Math.ceil(g / s.g)} × ${esc(s.label)}` : ''}</span></label>`;
      }).join('');
      openSheet('Grocery list (7 days)', `<p class="muted small">Built from seven generated days. Quantities are approximate.</p>${rows}`);
    }
  });
}

/* ---------- Actions ---------- */
on('eat-day', el => { const n = addDays(eatDay(), +el.dataset.d); if (n > today()) return; eatDate = n === today() ? null : n; render(); });
on('food-add', el => foodAddSheet(el.dataset.meal));
on('scan', el => scanSheet(el.dataset.meal));
on('meal-menu', el => mealMenu(el.dataset.meal));
on('entry-edit', el => editEntry(el.dataset.id));
on('meal-plan', () => mealPlanSheet());
