/* Exercise database and program generator */
'use strict';

// m: primary muscles, s: secondary, e: equipment, c: compound, l: lower body
const EXERCISES = [
  // Chest
  { n: 'Barbell bench press', m: ['chest'], s: ['triceps', 'shoulders'], e: 'barbell', c: 1 },
  { n: 'Incline barbell press', m: ['chest'], s: ['shoulders', 'triceps'], e: 'barbell', c: 1 },
  { n: 'Dumbbell bench press', m: ['chest'], s: ['triceps', 'shoulders'], e: 'dumbbell', c: 1 },
  { n: 'Incline dumbbell press', m: ['chest'], s: ['shoulders', 'triceps'], e: 'dumbbell', c: 1 },
  { n: 'Machine chest press', m: ['chest'], s: ['triceps'], e: 'machine', c: 1 },
  { n: 'Weighted dip', m: ['chest'], s: ['triceps', 'shoulders'], e: 'bodyweight', c: 1 },
  { n: 'Push-up', m: ['chest'], s: ['triceps', 'shoulders'], e: 'bodyweight', c: 1 },
  { n: 'Cable fly', m: ['chest'], s: [], e: 'cable', c: 0 },
  { n: 'Pec deck', m: ['chest'], s: [], e: 'machine', c: 0 },
  { n: 'Dumbbell fly', m: ['chest'], s: [], e: 'dumbbell', c: 0 },
  // Back
  { n: 'Pull-up', m: ['back'], s: ['biceps'], e: 'bodyweight', c: 1 },
  { n: 'Lat pulldown', m: ['back'], s: ['biceps'], e: 'cable', c: 1 },
  { n: 'Barbell row', m: ['back'], s: ['biceps'], e: 'barbell', c: 1 },
  { n: 'Chest-supported row', m: ['back'], s: ['biceps'], e: 'machine', c: 1 },
  { n: 'Seated cable row', m: ['back'], s: ['biceps'], e: 'cable', c: 1 },
  { n: 'One-arm dumbbell row', m: ['back'], s: ['biceps'], e: 'dumbbell', c: 1 },
  { n: 'Inverted row', m: ['back'], s: ['biceps'], e: 'bodyweight', c: 1 },
  { n: 'Straight-arm pulldown', m: ['back'], s: [], e: 'cable', c: 0 },
  { n: 'Dumbbell pullover', m: ['back'], s: ['chest'], e: 'dumbbell', c: 0 },
  // Shoulders
  { n: 'Overhead press', m: ['shoulders'], s: ['triceps'], e: 'barbell', c: 1 },
  { n: 'Seated dumbbell press', m: ['shoulders'], s: ['triceps'], e: 'dumbbell', c: 1 },
  { n: 'Machine shoulder press', m: ['shoulders'], s: ['triceps'], e: 'machine', c: 1 },
  { n: 'Pike push-up', m: ['shoulders'], s: ['triceps'], e: 'bodyweight', c: 1 },
  { n: 'Cable lateral raise', m: ['shoulders'], s: [], e: 'cable', c: 0 },
  { n: 'Dumbbell lateral raise', m: ['shoulders'], s: [], e: 'dumbbell', c: 0 },
  { n: 'Face pull', m: ['shoulders'], s: ['back'], e: 'cable', c: 0 },
  { n: 'Rear delt fly', m: ['shoulders'], s: ['back'], e: 'dumbbell', c: 0 },
  // Arms
  { n: 'Barbell curl', m: ['biceps'], s: [], e: 'barbell', c: 0 },
  { n: 'Dumbbell curl', m: ['biceps'], s: [], e: 'dumbbell', c: 0 },
  { n: 'Incline dumbbell curl', m: ['biceps'], s: [], e: 'dumbbell', c: 0 },
  { n: 'Hammer curl', m: ['biceps'], s: [], e: 'dumbbell', c: 0 },
  { n: 'Cable curl', m: ['biceps'], s: [], e: 'cable', c: 0 },
  { n: 'Chin-up', m: ['biceps', 'back'], s: [], e: 'bodyweight', c: 1 },
  { n: 'Triceps pushdown', m: ['triceps'], s: [], e: 'cable', c: 0 },
  { n: 'Overhead cable extension', m: ['triceps'], s: [], e: 'cable', c: 0 },
  { n: 'Skull crusher', m: ['triceps'], s: [], e: 'barbell', c: 0 },
  { n: 'Overhead dumbbell extension', m: ['triceps'], s: [], e: 'dumbbell', c: 0 },
  { n: 'Close-grip bench press', m: ['triceps'], s: ['chest'], e: 'barbell', c: 1 },
  { n: 'Bench dip', m: ['triceps'], s: [], e: 'bodyweight', c: 0 },
  // Quads / glutes
  { n: 'Back squat', m: ['quads', 'glutes'], s: ['hamstrings'], e: 'barbell', c: 1, l: 1 },
  { n: 'Front squat', m: ['quads'], s: ['glutes'], e: 'barbell', c: 1, l: 1 },
  { n: 'Hack squat', m: ['quads'], s: ['glutes'], e: 'machine', c: 1, l: 1 },
  { n: 'Leg press', m: ['quads', 'glutes'], s: [], e: 'machine', c: 1, l: 1 },
  { n: 'Goblet squat', m: ['quads'], s: ['glutes'], e: 'dumbbell', c: 1, l: 1 },
  { n: 'Bulgarian split squat', m: ['quads', 'glutes'], s: [], e: 'dumbbell', c: 1, l: 1 },
  { n: 'Walking lunge', m: ['quads', 'glutes'], s: [], e: 'dumbbell', c: 1, l: 1 },
  { n: 'Bodyweight squat', m: ['quads'], s: ['glutes'], e: 'bodyweight', c: 1, l: 1 },
  { n: 'Leg extension', m: ['quads'], s: [], e: 'machine', c: 0, l: 1 },
  { n: 'Sissy squat', m: ['quads'], s: [], e: 'bodyweight', c: 0, l: 1 },
  // Hamstrings / glutes
  { n: 'Deadlift', m: ['hamstrings', 'glutes', 'back'], s: [], e: 'barbell', c: 1, l: 1 },
  { n: 'Romanian deadlift', m: ['hamstrings', 'glutes'], s: ['back'], e: 'barbell', c: 1, l: 1 },
  { n: 'Dumbbell Romanian deadlift', m: ['hamstrings', 'glutes'], s: [], e: 'dumbbell', c: 1, l: 1 },
  { n: 'Hip thrust', m: ['glutes'], s: ['hamstrings'], e: 'barbell', c: 1, l: 1 },
  { n: 'Glute bridge', m: ['glutes'], s: ['hamstrings'], e: 'bodyweight', c: 0, l: 1 },
  { n: 'Lying leg curl', m: ['hamstrings'], s: [], e: 'machine', c: 0, l: 1 },
  { n: 'Seated leg curl', m: ['hamstrings'], s: [], e: 'machine', c: 0, l: 1 },
  { n: 'Nordic curl', m: ['hamstrings'], s: [], e: 'bodyweight', c: 0, l: 1 },
  { n: 'Single-leg Romanian deadlift', m: ['hamstrings', 'glutes'], s: [], e: 'bodyweight', c: 0, l: 1 },
  // Calves / abs
  { n: 'Standing calf raise', m: ['calves'], s: [], e: 'machine', c: 0, l: 1 },
  { n: 'Seated calf raise', m: ['calves'], s: [], e: 'machine', c: 0, l: 1 },
  { n: 'Dumbbell calf raise', m: ['calves'], s: [], e: 'dumbbell', c: 0, l: 1 },
  { n: 'Single-leg calf raise', m: ['calves'], s: [], e: 'bodyweight', c: 0, l: 1 },
  { n: 'Cable crunch', m: ['abs'], s: [], e: 'cable', c: 0 },
  { n: 'Hanging leg raise', m: ['abs'], s: [], e: 'bodyweight', c: 0 },
  { n: 'Ab wheel rollout', m: ['abs'], s: [], e: 'bodyweight', c: 0 },
  { n: 'Plank', m: ['abs'], s: [], e: 'bodyweight', c: 0 }
];
const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
const EX_BY_NAME = Object.fromEntries(EXERCISES.map(x => [x.n.toLowerCase(), x]));
const exInfo = name => EX_BY_NAME[String(name).toLowerCase()] || null;

const EQUIP_SETS = {
  gym: ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight'],
  dumbbell: ['dumbbell', 'bodyweight'],
  bodyweight: ['bodyweight']
};

function swapOptions(name, equip = 'gym') {
  const x = exInfo(name);
  const allowed = EQUIP_SETS[equip] || EQUIP_SETS.gym;
  if (!x) return EXERCISES.filter(e => allowed.includes(e.e)).map(e => e.n);
  return EXERCISES.filter(e => e.n !== x.n && e.m[0] === x.m[0] && allowed.includes(e.e))
    .sort((a, b) => (b.c === x.c) - (a.c === x.c)).map(e => e.n);
}

/* Slots: candidate exercises in order of preference */
const SLOT = {
  squat: ['Back squat', 'Hack squat', 'Goblet squat', 'Bulgarian split squat', 'Bodyweight squat'],
  squat2: ['Leg press', 'Front squat', 'Bulgarian split squat', 'Walking lunge', 'Sissy squat'],
  hinge: ['Romanian deadlift', 'Dumbbell Romanian deadlift', 'Single-leg Romanian deadlift'],
  deadlift: ['Deadlift', 'Dumbbell Romanian deadlift', 'Single-leg Romanian deadlift'],
  quadIso: ['Leg extension', 'Walking lunge', 'Sissy squat'],
  hamIso: ['Lying leg curl', 'Seated leg curl', 'Nordic curl'],
  glute: ['Hip thrust', 'Glute bridge'],
  calves: ['Standing calf raise', 'Dumbbell calf raise', 'Single-leg calf raise'],
  calves2: ['Seated calf raise', 'Dumbbell calf raise', 'Single-leg calf raise'],
  bench: ['Barbell bench press', 'Dumbbell bench press', 'Push-up'],
  incline: ['Incline dumbbell press', 'Incline barbell press', 'Push-up'],
  chestIso: ['Cable fly', 'Pec deck', 'Dumbbell fly', 'Push-up'],
  dip: ['Weighted dip', 'Push-up'],
  vpull: ['Pull-up', 'Lat pulldown', 'Inverted row'],
  vpull2: ['Lat pulldown', 'Chin-up', 'Pull-up'],
  row: ['Barbell row', 'One-arm dumbbell row', 'Inverted row'],
  row2: ['Chest-supported row', 'Seated cable row', 'One-arm dumbbell row', 'Inverted row'],
  ohp: ['Overhead press', 'Seated dumbbell press', 'Pike push-up'],
  ohp2: ['Seated dumbbell press', 'Machine shoulder press', 'Pike push-up'],
  lateral: ['Cable lateral raise', 'Dumbbell lateral raise'],
  rear: ['Face pull', 'Rear delt fly'],
  curl: ['Barbell curl', 'Dumbbell curl', 'Chin-up'],
  curl2: ['Incline dumbbell curl', 'Hammer curl', 'Cable curl'],
  tri: ['Triceps pushdown', 'Overhead dumbbell extension', 'Bench dip'],
  tri2: ['Overhead cable extension', 'Skull crusher', 'Overhead dumbbell extension', 'Bench dip'],
  abs: ['Cable crunch', 'Hanging leg raise', 'Ab wheel rollout', 'Plank']
};

const SPLITS = {
  3: { days: [1, 3, 5], plan: [
    ['Full body A', ['squat', 'bench', 'row', 'lateral', 'hamIso', 'curl']],
    ['Full body B', ['deadlift', 'ohp', 'vpull', 'incline', 'quadIso', 'tri']],
    ['Full body C', ['squat2', 'incline', 'row2', 'rear', 'calves', 'abs']]
  ] },
  4: { days: [1, 2, 4, 5], plan: [
    ['Upper A', ['bench', 'row', 'ohp2', 'vpull2', 'lateral', 'curl', 'tri']],
    ['Lower A', ['squat', 'hinge', 'quadIso', 'hamIso', 'calves', 'abs']],
    ['Upper B', ['incline', 'vpull', 'row2', 'chestIso', 'rear', 'curl2', 'tri2']],
    ['Lower B', ['deadlift', 'squat2', 'glute', 'hamIso', 'calves2', 'abs']]
  ] },
  5: { days: [1, 2, 3, 4, 5], plan: [
    ['Upper', ['bench', 'row', 'ohp2', 'vpull2', 'curl', 'tri']],
    ['Lower', ['squat', 'hinge', 'quadIso', 'hamIso', 'calves']],
    ['Push', ['incline', 'ohp', 'dip', 'lateral', 'tri2']],
    ['Pull', ['vpull', 'row2', 'rear', 'curl2', 'abs']],
    ['Legs', ['deadlift', 'squat2', 'glute', 'hamIso', 'calves2']]
  ] },
  6: { days: [1, 2, 3, 4, 5, 6], plan: [
    ['Push A', ['bench', 'ohp2', 'incline', 'lateral', 'tri']],
    ['Pull A', ['vpull', 'row', 'rear', 'curl', 'abs']],
    ['Legs A', ['squat', 'hinge', 'quadIso', 'hamIso', 'calves']],
    ['Push B', ['ohp', 'incline', 'chestIso', 'lateral', 'tri2']],
    ['Pull B', ['row2', 'vpull2', 'rear', 'curl2', 'abs']],
    ['Legs B', ['deadlift', 'squat2', 'glute', 'hamIso', 'calves2']]
  ] }
};

function pickSlot(slot, equip, used) {
  const allowed = EQUIP_SETS[equip];
  const cands = SLOT[slot].filter(n => allowed.includes(exInfo(n).e));
  return cands.find(n => !used.has(n)) || cands[0];
}

function generateProgram({ days, equip, focus }) {
  const split = SPLITS[days];
  const templates = split.plan.map(([name, slots]) => {
    const used = new Set();
    const ex = [];
    slots.forEach((slot, i) => {
      const n = pickSlot(slot, equip, used);
      if (!n || used.has(n)) return;
      used.add(n);
      const info = exInfo(n);
      const main = info.c && i < 2;
      let reps, sets, rest;
      if (info.e === 'bodyweight' && !info.c) { reps = '10-20'; sets = 3; rest = 60; }
      else if (main) { reps = focus === 'strength' ? '4-6' : '6-10'; sets = focus === 'strength' ? 4 : 3; rest = focus === 'strength' ? 210 : 150; }
      else if (info.c) { reps = '8-12'; sets = 3; rest = 120; }
      else { reps = '10-15'; sets = 3; rest = 75; }
      ex.push({ name: n, sets, reps, rest });
    });
    return { id: uid(), name, gen: true, ex };
  });
  const schedule = {};
  split.days.forEach((d, i) => schedule[d] = templates[i].id);
  return { templates, schedule };
}
