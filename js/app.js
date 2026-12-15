/* App shell: Today tab, navigation, startup */
'use strict';

let tab = 'today';
const TABS = { today: 'Today', train: 'Train', eat: 'Eat', progress: 'Progress', me: 'Me' };

function renderToday() {
  const d = new Date();
  const hr = d.getHours();
  let h = `<div class="hello"><div class="muted small">${d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
    <div class="h1">${hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}</div></div>`;

  if (!S.profile.onboarded) {
    h += `<div class="card accent"><b>Welcome to IronLog</b><p class="muted">Start with your profile. It takes about a minute and unlocks calorie targets, programs and goals.</p>
      <button class="primary block" data-act="onboard">Set up profile</button></div>`;
  }

  if (S.profile.onboarded && !S.prs.length && !S.workouts.length) {
    h += `<div class="card accent"><b>Add your current PRs</b><p class="muted">Your best recent lifts let the app rate your strength goals and suggest starting weights from day one.</p>
      <button class="primary block" data-act="pr-setup">Enter PRs</button></div>`;
  }

  // Workout
  if (S.active) {
    const done = S.active.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);
    h += `<div class="card"><div class="eyebrow">In progress</div><div class="row"><div><div class="h2">${esc(S.active.name)}</div><div class="muted small">${done} sets done</div></div><button class="primary" data-act="go" data-tab="train">Resume</button></div></div>`;
  } else {
    const tt = todaysTemplate();
    h += `<div class="card"><div class="eyebrow">Training</div>`;
    if (doneToday()) h += `<div class="row"><b>Workout complete</b><span class="pill ok">Done</span></div>`;
    else if (tt) h += `<div class="row"><div><div class="h2">${esc(tt.name)}</div><div class="muted small">${tt.ex.length} exercises${S.training.deload ? ' · deload' : ''}</div></div><button class="primary" data-act="w-start" data-id="${tt.id}">Start</button></div>`;
    else h += `<div class="row"><span class="muted">${S.templates.length ? 'Rest day' : 'No program yet'}</span><button data-act="go" data-tab="train">${S.templates.length ? 'Train anyway' : 'Set up'}</button></div>`;
    h += `</div>`;
  }

  // Nutrition
  const tg = targets(), tot = dayTotals(today());
  h += `<div class="card" data-act="go" data-tab="eat"><div class="eyebrow">Nutrition</div>`;
  if (tg) {
    const left = tg.kcal - tot.kcal;
    h += `<div class="row"><div><span class="big">${r0(Math.abs(left)).toLocaleString()}</span> <span class="muted small">kcal ${left >= 0 ? 'left' : 'over'}</span></div><span class="muted small">${r0(tot.kcal)} / ${tg.kcal}</span></div>
      ${bar(tot.kcal / tg.kcal * 100, tot.kcal > tg.kcal * 1.05 ? 'hi' : '')}
      <div class="row small"><span>Protein</span><span><b>${r0(tot.p)}</b> / ${tg.p} g</span></div>${bar(tot.p / tg.p * 100, 'm-p')}`;
  } else h += `<p class="muted">Log a weigh-in to get calorie and macro targets.</p>`;
  h += `</div>`;

  // Body
  const tw = trendWeightKg(), rate = weeklyRateKg(), bf = latestBf();
  h += `<div class="stat-grid">
    <div class="stat" data-act="body-add"><div class="muted small">Trend weight</div><b>${tw ? fmtW(tw) : '–'}</b><div class="muted small">${rate != null ? (rate >= 0 ? '+' : '−') + r1(Math.abs(kgToDisp(rate))) + ' /wk' : 'Tap to log'}</div></div>
    <div class="stat" data-act="body-add"><div class="muted small">Body fat</div><b>${bf ? r1(bf.bf) + '%' : '–'}</b><div class="muted small">${bf ? fmtDate(bf.date) : 'Tap to log'}</div></div>`;
  const act = S.activity[today()];
  h += `<div class="stat" data-act="watch-paste"><div class="muted small">Steps</div><b>${act && act.steps != null ? act.steps.toLocaleString() : '–'}</b><div class="muted small">${act ? 'From Watch' : 'Paste Watch data'}</div></div>
    <div class="stat" data-act="watch-paste"><div class="muted small">Active energy</div><b>${act && act.kcal != null ? act.kcal + ' kcal' : '–'}</b><div class="muted small">${act ? 'Estimate' : ' '}</div></div></div>`;

  // Insights
  const ins = insights();
  h += `<div class="section-head"><h2>Insights</h2></div>`;
  if (!ins.length) h += `<div class="card muted">You're all caught up.</div>`;
  else h += ins.map(i => `<div class="insight ${i.level}"><span class="dot"></span><div class="grow">${esc(i.text)}${i.act ? `<div><button class="link" data-act="${i.act}">${esc(i.label)}</button></div>` : ''}</div></div>`).join('');
  return h;
}

function render() {
  $$('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#title').textContent = tab === 'train' && S.active ? 'Workout' : TABS[tab];
  const fn = { today: renderToday, train: renderTrain, eat: renderEat, progress: renderProgress, me: renderMe }[tab];
  try { $('main').innerHTML = fn(); }
  catch (e) { console.error(e); $('main').innerHTML = `<div class="card"><b>Something went wrong on this screen.</b><p class="muted small">${esc(e.message)}</p></div>`; }
  updElapsed();
}
function go(t) { tab = t; if (t === 'train' && !S.active) trainView = 'main'; render(); }

function updElapsed() {
  const el = $('#elapsed');
  if (el && S.active) el.textContent = fmtTime(Math.floor((Date.now() - S.active.start) / 1000)) + ' elapsed';
}

function applyTheme() {
  const t = S.profile.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name=theme-color]').setAttribute('content', dark ? '#0e0e0f' : '#f5f5f3');
}

/* ---------- Events ---------- */
on('go', el => { go(el.dataset.tab); window.scrollTo(0, 0); });
on('tab', el => { go(el.dataset.tab); window.scrollTo(0, 0); });
on('sheet-close', () => closeSheet());

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) { ev.preventDefault(); fn(el, ev); }
});
$('#file').addEventListener('change', ev => { const f = ev.target.files[0]; if (f) importFile(f); ev.target.value = ''; });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
setInterval(updElapsed, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheetStack.length && tab === 'today') render(); });

(async function init() {
  try { await loadState(); }
  catch (e) { toast("Storage isn't available. Data won't be saved."); }
  await loadPhotos();
  applyTheme();
  if (S.active) tab = 'train';
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
