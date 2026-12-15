/* Core: state, storage (IndexedDB), units, dates, UI helpers, charts */
'use strict';

const APP_VERSION = '1.1.0';
const STATE_KEY = 'state';

/* ---------- Default state ---------- */
function defaultState() {
  return {
    v: 1,
    profile: { sex: 'male', age: 30, heightCm: 178, experience: 'intermediate', activity: 1.55, units: 'imperial', theme: 'auto', onboarded: false },
    nutrition: { phase: 'maintain', ratePct: 0.25, proteinPerLbLbm: 1.0, fatPct: 25, tdeeOverride: null, lastCheckin: null, checkins: [] },
    training: { rest: 120, model: 'double', deload: false, lastDeload: null, programStart: null, schedule: {} },
    body: [],          // {id,date,weightKg,bf,lbmKg,method}
    measurements: [],  // {id,date,neck,chest,arms,waist,hips,thighs,calves} in cm
    templates: [],     // {id,name,gen,ex:[{name,sets,reps,rest}]}
    workouts: [],      // {id,name,date,dur,deload,exercises:[{name,sets:[{w,r,rir}]}]}
    active: null,
    foods: {},         // id -> {id,name,brand,per100:{kcal,p,c,f},servings:[{label,g}],source,code}
    recentFoods: [],
    meals: [],         // saved meals {id,name,items:[{foodId,grams}]}
    log: {},           // 'YYYY-MM-DD' -> [{id,meal,foodId,name,grams,kcal,p,c,f}]
    activity: {},      // 'YYYY-MM-DD' -> {steps,kcal}
    goals: [],
    prs: [],           // starting PRs {id,exercise,w,r,date}
    usdaKey: 'DEMO_KEY'
  };
}

/* ---------- IndexedDB ---------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('ironlog', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'id' });
      };
      r.onsuccess = () => { DB.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = DB.db.transaction(store, mode);
      const s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => res(out && 'result' in out ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  },
  get(key) { return DB.tx('kv', 'readonly', s => s.get(key)); },
  set(key, val) { return DB.tx('kv', 'readwrite', s => s.put(val, key)); },
  photoAll() { return DB.tx('photos', 'readonly', s => s.getAll()); },
  photoPut(p) { return DB.tx('photos', 'readwrite', s => s.put(p)); },
  photoDel(id) { return DB.tx('photos', 'readwrite', s => s.delete(id)); },
  photoClear() { return DB.tx('photos', 'readwrite', s => s.clear()); }
};

let S = defaultState();
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    DB.set(STATE_KEY, JSON.parse(JSON.stringify(S))).catch(() => toast("Couldn't save your data"));
  }, 150);
}
function saveNow() { clearTimeout(saveTimer); return DB.set(STATE_KEY, JSON.parse(JSON.stringify(S))); }

function mergeDefaults(d) {
  const def = defaultState();
  for (const k of Object.keys(def)) {
    if (d[k] === undefined) d[k] = def[k];
    else if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) && k !== 'foods' && k !== 'log' && k !== 'activity')
      d[k] = Object.assign({}, def[k], d[k]);
  }
  return d;
}

async function loadState() {
  await DB.open();
  const d = await DB.get(STATE_KEY);
  if (d) { S = mergeDefaults(d); return; }
  S = defaultState();
  // Migrate workouts from the earlier prototype, if present
  try {
    const old = JSON.parse(localStorage.getItem('lift-data-v1'));
    if (old && Array.isArray(old.workouts)) {
      S.workouts = old.workouts.map(w => ({ ...w, exercises: w.exercises.map(e => ({ name: e.name, sets: e.sets.map(s => ({ w: s.w, r: s.r, rir: s.rir })) })) }));
    }
  } catch (e) {}
}

/* ---------- Ids, dates ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dkey = (d = new Date()) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const today = () => dkey(new Date());
const parseD = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseD(k); d.setDate(d.getDate() + n); return dkey(d); };
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 86400000);
const fmtDate = (k, opts = { month: 'short', day: 'numeric' }) => parseD(k).toLocaleDateString(undefined, opts);
const fmtTime = sec => Math.floor(sec / 60) + ':' + String(Math.max(0, sec) % 60).padStart(2, '0');
function weekStart(k = today()) { const d = parseD(k); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return dkey(d); }

/* ---------- Units ---------- */
const KG_PER_LB = 0.45359237;
const imperial = () => S.profile.units === 'imperial';
const wUnit = () => imperial() ? 'lb' : 'kg';
const lenUnit = () => imperial() ? 'in' : 'cm';
const kgToDisp = kg => kg == null ? null : (imperial() ? kg / KG_PER_LB : kg);
const dispToKg = v => v == null || v === '' ? null : (imperial() ? +v * KG_PER_LB : +v);
const cmToDisp = cm => cm == null ? null : (imperial() ? cm / 2.54 : cm);
const dispToCm = v => v == null || v === '' ? null : (imperial() ? +v * 2.54 : +v);
const r1 = n => Math.round(n * 10) / 10;
const r0 = n => Math.round(n);
const fmtW = kg => kg == null ? '–' : r1(kgToDisp(kg)) + ' ' + wUnit();
const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;

/* ---------- DOM helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* Bottom sheet */
const sheetStack = [];
function openSheet(title, html, onClose) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-head"><b>${esc(title)}</b><button class="icon-btn" data-act="sheet-close" aria-label="Close">✕</button></div>
    <div class="sheet-body">${html}</div></div>`;
  wrap.addEventListener('click', e => { if (e.target === wrap) closeSheet(); });
  document.body.appendChild(wrap);
  sheetStack.push({ wrap, onClose });
  document.body.classList.add('noscroll');
  requestAnimationFrame(() => wrap.classList.add('open'));
  return wrap;
}
function closeSheet() {
  const s = sheetStack.pop(); if (!s) return;
  s.wrap.classList.remove('open');
  setTimeout(() => s.wrap.remove(), 220);
  if (s.onClose) s.onClose();
  if (!sheetStack.length) document.body.classList.remove('noscroll');
}
function closeAllSheets() { while (sheetStack.length) closeSheet(); }
const topSheet = () => sheetStack.length ? sheetStack[sheetStack.length - 1].wrap : null;

function confirmSheet(title, text, okLabel, danger) {
  return new Promise(res => {
    let done = false;
    const w = openSheet(title, `<p class="muted">${esc(text)}</p>
      <div class="btn-row"><button data-k="no">Cancel</button><button class="${danger ? 'btn-danger' : 'primary'}" data-k="yes">${esc(okLabel)}</button></div>`,
      () => { if (!done) res(false); });
    w.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { done = true; res(b.dataset.k === 'yes'); closeSheet(); }));
  });
}

/* Read form fields inside an element into an object (by name) */
function formVals(el) {
  const o = {};
  $$('input[name],select[name],textarea[name]', el).forEach(i => {
    o[i.name] = i.type === 'checkbox' ? i.checked : i.value.trim();
  });
  return o;
}

/* ---------- Charts (SVG) ---------- */
function lineChart(series, opts = {}) {
  const W = 360, H = opts.h || 170, P = { l: 38, r: 10, t: 10, b: 22 };
  const all = series.flatMap(s => s.pts);
  if (all.length < 2) return `<div class="empty-chart muted">${esc(opts.empty || 'Not enough data yet')}</div>`;
  let xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (opts.yMin != null) y0 = Math.min(y0, opts.yMin);
  if (opts.yMax != null) y1 = Math.max(y1, opts.yMax);
  const pad = (y1 - y0) * 0.12 || 1; y0 -= pad; y1 += pad;
  if (x1 === x0) x1 = x0 + 1;
  const X = x => P.l + (x - x0) / (x1 - x0) * (W - P.l - P.r);
  const Y = y => H - P.b - (y - y0) / (y1 - y0) * (H - P.t - P.b);
  let g = '';
  for (let i = 0; i <= 3; i++) {
    const v = y0 + (y1 - y0) * i / 3, y = Y(v);
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}" class="grid"/><text x="${P.l - 6}" y="${y + 4}" text-anchor="end" class="axis">${opts.fmtY ? opts.fmtY(v) : r1(v)}</text>`;
  }
  const fx = opts.fmtX || (t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
  g += `<text x="${P.l}" y="${H - 4}" class="axis">${esc(fx(x0))}</text><text x="${W - P.r}" y="${H - 4}" text-anchor="end" class="axis">${esc(fx(x1))}</text>`;
  for (const s of series) {
    if (!s.pts.length) continue;
    if (s.dots) g += s.pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="2.5" class="${s.cls || 'c1'} dot"/>`).join('');
    if (s.line !== false && s.pts.length > 1) g += `<polyline fill="none" class="${s.cls || 'c1'} ln" points="${s.pts.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>`;
  }
  if (opts.target != null && opts.target >= y0 && opts.target <= y1) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(opts.target)}" y2="${Y(opts.target)}" class="target"/>`;
  const legend = series.filter(s => s.name).map(s => `<span class="lg"><i class="${s.cls || 'c1'}"></i>${esc(s.name)}</span>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(opts.label || 'Chart')}">${g}</svg>${legend ? `<div class="legend">${legend}</div>` : ''}`;
}

function bar(pct, cls = '') {
  return `<div class="bar ${cls}"><div style="width:${clamp(pct, 0, 100)}%"></div></div>`;
}

/* ---------- Event registry ---------- */
const ACTIONS = {};
function on(name, fn) { ACTIONS[name] = fn; }
