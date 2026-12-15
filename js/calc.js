/* Calculations: body composition, trends, nutrition targets, progression, goals, insights */
'use strict';

const e1rm = (w, r) => (w > 0 && r > 0) ? (r === 1 ? w : w * (1 + r / 30)) : 0;  // Epley
/* Bodyweight moves: count part of bodyweight as load, so reps-only PRs still get an e1RM */
const BW_FACTOR = { 'pull-up': 1, 'chin-up': 1, 'weighted dip': 1, 'push-up': 0.65, 'inverted row': 0.6, 'pike push-up': 0.6 };
let _bw = { k: null, v: 0 };
function bodyDisp() {
  const last = S.body.length ? S.body[S.body.length - 1].weightKg : 0;
  const k = S.body.length + '|' + S.profile.units + '|' + last;
  if (_bw.k !== k) _bw = { k, v: kgToDisp(trendWeightKg() || latestWeightKg()) || 0 };
  return _bw.v;
}
const bwAdd = name => (BW_FACTOR[String(name).toLowerCase()] || 0) * bodyDisp();
const e1rmEx = (name, w, r) => e1rm((+w || 0) + bwAdd(name), +r);
const prFor = name => (S.prs || []).find(p => p.exercise === name);
const prE1 = name => { const p = prFor(name); return p ? e1rmEx(name, p.w, p.r) : 0; };
const parseReps = s => { const m = String(s || '').match(/(\d+)\s*[-–]\s*(\d+)/); if (m) return [+m[1], +m[2]]; const n = parseInt(s); return n ? [n, n] : [8, 12]; };

/* ---------- Body ---------- */
const bodySorted = () => [...S.body].sort((a, b) => a.date < b.date ? -1 : 1);
const weights = () => bodySorted().filter(b => b.weightKg);

function latestWeightKg() { const w = weights(); return w.length ? w[w.length - 1].weightKg : null; }
function latestBf() {
  const b = bodySorted().filter(x => x.bf != null || (x.lbmKg && x.weightKg));
  if (!b.length) return null;
  const x = b[b.length - 1];
  return { bf: x.bf != null ? x.bf : (1 - x.lbmKg / x.weightKg) * 100, date: x.date, method: x.method };
}
function currentLbmKg() {
  const b = bodySorted().filter(x => x.lbmKg);
  const lb = b.length ? b[b.length - 1] : null;
  const bf = latestBf();
  const w = trendWeightKg() || latestWeightKg();
  if (bf && w && (!lb || bf.date >= lb.date)) return w * (1 - bf.bf / 100);
  return lb ? lb.lbmKg : null;
}

/* Exponentially smoothed trend weight, gap-aware */
function trendSeries() {
  const w = weights(); if (!w.length) return [];
  let t = w[0].weightKg, prev = w[0].date;
  return w.map((x, i) => {
    if (i) { const gap = Math.max(1, daysBetween(prev, x.date)); const a = 1 - Math.pow(0.9, gap); t = t + a * (x.weightKg - t); prev = x.date; }
    return { date: x.date, raw: x.weightKg, trend: t };
  });
}
function trendWeightKg() { const t = trendSeries(); return t.length ? t[t.length - 1].trend : null; }

/* Linear regression slope (y per day) over points [{d: dayIndex, y}] */
function slope(pts) {
  if (pts.length < 2) return null;
  const n = pts.length, mx = pts.reduce((a, p) => a + p.d, 0) / n, my = pts.reduce((a, p) => a + p.y, 0) / n;
  let num = 0, den = 0; pts.forEach(p => { num += (p.d - mx) * (p.y - my); den += (p.d - mx) ** 2; });
  return den ? num / den : null;
}
/* Weekly weight change (kg/week) over the last `days` days */
function weeklyRateKg(days = 21) {
  const from = addDays(today(), -days);
  const pts = weights().filter(x => x.date >= from).map(x => ({ d: daysBetween(from, x.date), y: x.weightKg }));
  if (pts.length < 4 || pts[pts.length - 1].d - pts[0].d < 7) return null;
  return slope(pts) * 7;
}

/* ---------- Nutrition ---------- */
function bmr() {
  const lbm = currentLbmKg();
  if (lbm) return 370 + 21.6 * lbm;               // Katch-McArdle
  const w = trendWeightKg() || latestWeightKg(); if (!w) return null;
  const p = S.profile;                              // Mifflin-St Jeor
  return 10 * w + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'female' ? -161 : 5);
}
const formulaTdee = () => { const b = bmr(); return b ? b * S.profile.activity : null; };
const tdee = () => S.nutrition.tdeeOverride || formulaTdee();
const calorieFloor = () => S.profile.sex === 'female' ? 1200 : 1500;

function phaseDeltaKcal() {
  const n = S.nutrition, w = trendWeightKg() || latestWeightKg();
  if (!w || n.phase === 'maintain') return 0;
  const kgPerWeek = w * n.ratePct / 100;
  return (n.phase === 'cut' ? -1 : 1) * kgPerWeek * 7700 / 7;
}

function targets() {
  const t = tdee(); if (!t) return null;
  let kcal = t + phaseDeltaKcal();
  const floored = kcal < calorieFloor();
  kcal = Math.max(kcal, calorieFloor());
  const w = trendWeightKg() || latestWeightKg();
  const lbm = currentLbmKg();
  let p = lbm ? (lbm / KG_PER_LB) * S.nutrition.proteinPerLbLbm : w * 1.8;
  let f = Math.max(kcal * S.nutrition.fatPct / 100 / 9, w * 0.6);
  let c = Math.max(0, (kcal - p * 4 - f * 9) / 4);
  return { kcal: r0(kcal), p: r0(p), c: r0(c), f: r0(f), floored, tdee: r0(t) };
}

function dayTotals(k) {
  const L = S.log[k] || [];
  return L.reduce((a, e) => ({ kcal: a.kcal + e.kcal, p: a.p + e.p, c: a.c + e.c, f: a.f + e.f }), { kcal: 0, p: 0, c: 0, f: 0 });
}
function loggedDays(from, to = today()) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) { const t = dayTotals(k); if (t.kcal >= 800) out.push({ k, ...t }); }
  return out;
}

/* Weekly check-in: estimate real TDEE from intake and weight change */
function checkinData() {
  const from = addDays(today(), -21), to = addDays(today(), -1);
  const days = loggedDays(from, to);
  const pts = weights().filter(x => x.date >= from && x.date <= today()).map(x => ({ d: daysBetween(from, x.date), y: x.weightKg }));
  const enough = days.length >= 10 && pts.length >= 5 && pts[pts.length - 1].d - pts[0].d >= 10;
  const out = { days: days.length, weighIns: pts.length, enough };
  if (!enough) return out;
  const avgIn = days.reduce((a, d) => a + d.kcal, 0) / days.length;
  const sl = slope(pts);                                 // kg/day
  const est = avgIn - sl * 7700;
  const cur = tdee() || est;
  let next = 0.5 * cur + 0.5 * est;                     // smooth
  next = clamp(next, cur - 250, cur + 250);              // cap change per check-in
  return { ...out, avgIn: r0(avgIn), kgPerWeek: sl * 7, est: r0(est), cur: r0(cur), next: r0(next) };
}
const checkinDue = () => !S.nutrition.lastCheckin || daysBetween(S.nutrition.lastCheckin, today()) >= 7;

/* ---------- Training ---------- */
function exSessions(name) {
  const out = [];
  for (const w of S.workouts) for (const e of w.exercises) if (e.name === name && e.sets.length)
    out.push({ date: w.date, sets: e.sets, best: Math.max(...e.sets.map(s => e1rmEx(name, s.w, s.r))), deload: w.deload });
  return out.sort((a, b) => a.date - b.date);
}
function lastSets(name) { const s = exSessions(name); return s.length ? s[s.length - 1].sets : null; }
function bestE1(name) { return Math.max(prE1(name), exSessions(name).reduce((m, s) => Math.max(m, s.best), 0)); }
function allExNames(historyOnly) {
  const set = new Set();
  if (!historyOnly) { S.templates.forEach(t => t.ex.forEach(e => set.add(e.name))); EXERCISES.forEach(e => set.add(e.n)); }
  S.workouts.forEach(w => w.exercises.forEach(e => set.add(e.name)));
  (S.prs || []).forEach(p => set.add(p.exercise));
  return [...set].sort();
}

function increment(name) {
  const x = exInfo(name);
  if (imperial()) return x && x.l && x.c ? 10 : 5;
  return x && x.l && x.c ? 5 : 2.5;
}
const roundTo = (v, step) => Math.round(v / step) * step;

/* Suggested working weight for next session */
function suggest(name, repsStr) {
  const [lo, hi] = parseReps(repsStr);
  const step = imperial() ? 2.5 : 1.25;
  const last = lastSets(name);
  if (!last) {
    // No logged sessions yet: start from the entered PR
    const p = prFor(name); if (!p) return null;
    let w = roundTo(prE1(name) / (1 + (lo + 2) / 30) - bwAdd(name), step);
    if (S.training.deload) w = roundTo(w * 0.9, step);
    return { w: Math.max(0, w), why: `From your PR (${p.w} × ${p.r}): about ${lo} reps with 2 in reserve.` };
  }
  const work = last.filter(s => +s.w > 0); if (!work.length) return null;
  const top = Math.max(...work.map(s => +s.w));
  const inc = increment(name);
  let w = top, why = 'Same weight. Aim for more reps.';
  const model = S.training.model;
  if (model === 'double') {
    if (work.every(s => +s.r >= hi)) { w = top + inc; why = `Hit ${hi} reps on every set last time.`; }
  } else if (model === 'rir') {
    const rirs = work.map(s => num(s.rir)).filter(v => v != null);
    const avg = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;
    if (work.every(s => +s.r >= hi) || (avg != null && avg >= 3)) { w = top + inc; why = avg != null && avg >= 3 ? `Average RIR was ${r1(avg)}. Too easy.` : `Hit ${hi} reps on every set.`; }
    else if (avg != null && avg < 0.5 && work.some(s => +s.r < lo)) { w = top - inc; why = 'Reps fell below the range at failure.'; }
  } else if (model === 'percent') {
    const best = bestE1(name);
    if (best) { w = roundTo(best / (1 + (lo + 2) / 30) - bwAdd(name), step); why = `About ${lo} reps with 2 in reserve, from best e1RM ${r0(best)}.`; }
  }
  if (S.training.deload) { w = roundTo(w * 0.9, step); why = 'Deload: about 10% lighter, fewer sets.'; }
  return { w: Math.max(0, roundTo(w, step)), why };
}

function stalledLifts() {
  const out = [];
  for (const n of allExNames(true)) {
    const s = exSessions(n).filter(x => !x.deload);
    if (s.length < 4) continue;
    const before = Math.max(...s.slice(0, -3).map(x => x.best));
    const recent = Math.max(...s.slice(-3).map(x => x.best));
    const recentDays = (Date.now() - s[s.length - 1].date) / 86400000;
    if (recent <= before && recentDays < 21) out.push(n);
  }
  return out;
}

/* Hard sets per muscle for the week containing `k` (primary = 1, secondary = 0.5) */
function weeklyVolume(k = today()) {
  const from = parseD(weekStart(k)).getTime(), to = from + 7 * 86400000;
  const v = Object.fromEntries(MUSCLES.map(m => [m, 0]));
  for (const w of S.workouts) {
    if (w.date < from || w.date >= to) continue;
    for (const e of w.exercises) {
      const x = exInfo(e.name); if (!x) continue;
      const n = e.sets.length;
      x.m.forEach(m => v[m] += n);
      x.s.forEach(m => v[m] += n * 0.5);
    }
  }
  return v;
}
const VOLUME_BANDS = { low: 6, maintain: 10, high: 20 };

function plates(target, bar) {
  const avail = imperial() ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25];
  let per = (target - bar) / 2; if (per < 0) return null;
  const out = [];
  for (const p of avail) while (per >= p - 1e-9) { out.push(p); per -= p; }
  return { plates: out, leftover: r1(per * 2) };
}

/* ---------- Goals ---------- */
const MONTHLY_STRENGTH = { beginner: 0.04, intermediate: 0.015, advanced: 0.006 };   // e1RM gain / month
const MONTHLY_LEAN_KG = { beginner: 0.9, intermediate: 0.45, advanced: 0.2 };

function feasibility(neededMonths, availMonths) {
  if (availMonths == null) return null;
  if (availMonths <= 0) return 'unlikely';
  const r = neededMonths / availMonths;
  return r <= 1 ? 'realistic' : r <= 1.75 ? 'aggressive' : 'unlikely';
}
const monthsUntil = k => k ? daysBetween(today(), k) / 30.4 : null;
const addMonthsKey = m => addDays(today(), Math.round(m * 30.4));

function evalGoal(g) {
  const exp = S.profile.experience;
  if (g.type === 'strength') {
    const target = e1rmEx(g.exercise, g.weight, g.reps);
    const sessions = exSessions(g.exercise);
    const cur = bestE1(g.exercise);
    const pr = prFor(g.exercise);
    const metSet = sessions.some(s => s.sets.some(x => +x.w >= +g.weight && +x.r >= +g.reps)) || !!(pr && +pr.w >= +g.weight && +pr.r >= +g.reps);
    const pct = target ? clamp(cur / target * 100, 0, 100) : 0;
    // Trend from last 8 weeks
    const since = Date.now() - 56 * 86400000;
    const pts = sessions.filter(s => s.date >= since).map(s => ({ d: (s.date - since) / 86400000, y: s.best }));
    const sl = pts.length >= 3 ? slope(pts) : null;
    let months;
    if (metSet || cur >= target) months = 0;
    else if (sl && sl > 0) months = (target - cur) / (sl * 30.4);
    else if (cur) months = Math.log(target / cur) / Math.log(1 + MONTHLY_STRENGTH[exp]);
    const typical = cur ? Math.log(target / Math.max(cur, 1)) / Math.log(1 + MONTHLY_STRENGTH[exp]) : null;
    const feas = metSet ? 'done' : feasibility(Math.max(typical || 0, 0), monthsUntil(g.deadline)) || (typical != null ? (typical <= 6 ? 'realistic' : typical <= 12 ? 'aggressive' : 'unlikely') : null);
    return { pct, cur, target, done: metSet, eta: months != null && isFinite(months) && months > 0 ? addMonthsKey(months) : null, feas,
      detail: metSet ? 'Goal lift completed' : cur >= target ? `Your best e1RM (${r0(cur)}) says you're ready. Try ${g.weight} × ${g.reps}.` : cur ? `Best e1RM ${r0(cur)} of ${r0(target)} ${wUnit()}${bwAdd(g.exercise) ? ' (includes bodyweight)' : ''}` : 'No sets logged for this exercise yet' };
  }
  if (g.type === 'physique') {
    const w = trendWeightKg() || latestWeightKg(); const bf = latestBf();
    if (!w || !bf) return { pct: 0, detail: 'Log your weight and body fat % to track this goal', feas: null };
    const lean = w * (1 - bf.bf / 100), fat = w - lean;
    const tLean = g.weightKg * (1 - g.bf / 100), tFat = g.weightKg - tLean;
    const dLean = tLean - lean, dFat = tFat - fat;
    const leanMonths = dLean > 0 ? dLean / MONTHLY_LEAN_KG[exp] : 0;
    const fatMonths = dFat < 0 ? -dFat / (w * 0.006 * 4.33) : 0;   // ~0.6% BW/week fat loss
    const months = leanMonths + fatMonths;
    const startLean = g.start ? g.start.leanKg : lean;
    const pct = Math.abs(tLean - startLean) > 0.1 ? clamp((lean - startLean) / (tLean - startLean) * 100, 0, 100) : (Math.abs(dFat) < 0.5 ? 100 : 0);
    let plan;
    if (dLean > 0.5 && dFat < -0.5) plan = bf.bf > g.bf + 4 ? 'Cut first, then lean bulk' : 'Lean bulk, then a short cut';
    else if (dLean > 0.5) plan = 'Lean bulk';
    else if (dFat < -0.5) plan = 'Cut';
    else plan = 'Maintain and recomp';
    const done = Math.abs(dLean) < 0.5 && dFat <= 0.5;
    const availM = monthsUntil(g.deadline);
    const feas = done ? 'done' : feasibility(months, availM) || (months <= 6 ? 'realistic' : months <= 15 ? 'aggressive' : 'unlikely');
    return { pct, lean, tLean, fat, tFat, dLean, dFat, months, plan, done, feas, eta: months > 0 ? addMonthsKey(months) : null,
      detail: `Lean ${fmtW(lean)} → ${fmtW(tLean)} · fat ${fmtW(fat)} → ${fmtW(tFat)}` };
  }
  return {};
}

/* ---------- Insights / in-app reminders ---------- */
function insights() {
  const out = [];
  const add = (level, text, act, label) => out.push({ level, text, act, label });
  const t = today();
  const w = weights();
  if (!w.length) add('todo', 'Log your first weigh-in to unlock calorie targets and trends.', 'body-add', 'Log weight');
  else { const d = daysBetween(w[w.length - 1].date, t); if (d >= 3) add('todo', `Weigh-in due. Last entry was ${d} days ago.`, 'body-add', 'Log weight'); }
  const bf = latestBf();
  if (w.length && (!bf || daysBetween(bf.date, t) > 30)) add('info', bf ? `Body fat last measured ${daysBetween(bf.date, t)} days ago. Re-test with the same method.` : 'Add a body fat % reading to use lean-mass-based targets.', 'body-add', 'Add reading');

  if (checkinDue() && S.body.length) add('todo', 'Weekly check-in is ready.', 'checkin', 'Open check-in');

  const tg = targets();
  if (tg && tg.floored) add('warn', `Your calorie target was raised to the ${calorieFloor()} kcal safety floor. Consider a slower rate.`, null);

  const from7 = addDays(t, -7), days = loggedDays(from7, addDays(t, -1));
  if (S.recentFoods.length || Object.keys(S.log).length) {
    if (days.length < 5) add('info', `Food logged on ${days.length} of the last 7 days. Consistent logging makes the calorie adjustments accurate.`, null);
    if (tg && days.length >= 3) {
      const low = days.filter(d => d.p < tg.p * 0.9).length;
      if (low >= 3) add('warn', `Protein was under target on ${low} of ${days.length} logged days this week.`, null);
    }
  }

  const rate = weeklyRateKg();
  const lw = trendWeightKg();
  if (rate != null && lw) {
    const pct = rate / lw * 100, n = S.nutrition;
    const want = n.phase === 'cut' ? -n.ratePct : n.phase === 'bulk' ? n.ratePct : 0;
    const dir = rate >= 0 ? '+' : '−';
    const s = `${dir}${r1(Math.abs(kgToDisp(rate)))} ${wUnit()}/week`;
    if (Math.abs(pct - want) > 0.25) add('info', `Weight trend is ${s}, ${pct > want ? 'faster gain or slower loss' : 'slower gain or faster loss'} than your ${n.phase} target. The weekly check-in will adjust calories.`, null);
    else add('good', `Weight trend is ${s}, on target for your ${n.phase} phase.`, null);
  }

  const stalled = stalledLifts();
  if (stalled.length) add('warn', `Stalled for 3+ sessions: ${stalled.slice(0, 3).join(', ')}. Try a deload, a rep-range change, or a swap.`, null);

  const lastDeload = S.training.lastDeload, start = S.training.programStart;
  const ref = lastDeload || start;
  if (ref && daysBetween(ref, t) >= 42 && !S.training.deload) add('info', `It's been ${Math.floor(daysBetween(ref, t) / 7)} weeks since your last deload.`, 'deload-on', 'Start deload week');

  const recent = S.workouts.filter(x => Date.now() - x.date < 3 * 86400000);
  for (const wk of recent) for (const e of wk.exercises) {
    const pr = prFor(e.name);
    const prev = Math.max(pr && pr.date < dkey(new Date(wk.date)) ? prE1(e.name) : 0, exSessions(e.name).filter(s => s.date < wk.date).reduce((m, s) => Math.max(m, s.best), 0));
    const best = Math.max(...e.sets.map(s => e1rmEx(e.name, s.w, s.r)));
    if (prev && best > prev) { const top = e.sets.reduce((a, s) => e1rmEx(e.name, s.w, s.r) > e1rmEx(e.name, a.w, a.r) ? s : a); add('good', `New PR: ${e.name} ${top.w} × ${top.r} (e1RM ${r0(best)}).`, null); }
  }

  const dow = (new Date().getDay() + 6) % 7;
  if (dow >= 4 && S.workouts.length) {
    const v = weeklyVolume();
    const low = MUSCLES.filter(m => m !== 'abs' && v[m] < VOLUME_BANDS.low);
    if (low.length && low.length < 6) add('info', `Low volume this week (under ${VOLUME_BANDS.low} sets): ${low.join(', ')}.`, null);
  }

  for (const g of S.goals) {
    const r = evalGoal(g);
    if (r.done) add('good', `Goal reached: ${goalTitle(g)}.`, null);
    else if (r.eta) add('info', `${goalTitle(g)}: projected around ${fmtDate(r.eta, { month: 'short', year: 'numeric' })}.`, null);
  }
  return out;
}

function goalTitle(g) {
  if (g.type === 'strength') return `${g.exercise} ${g.weight} × ${g.reps}`;
  if (g.type === 'physique') return `${fmtW(g.weightKg)} at ${g.bf}% body fat`;
  return 'Goal';
}
