import * as save from './save.js';

// Every ship is a sidegrade, never an upgrade: each one trades firepower for
// echo safety or the reverse. Coins are earned by playing only. That is the
// whole anti-pay-to-win position and it is enforced here, not by policy.
// Prices are set against a measured median run of ~6,300 score (63 coins) plus
// ~600 coins/day of missions: WRAITH lands around day 2, LANCE around day 7,
// VECTOR around day 14. Unlocking everything in one sitting kills the meta.
export const SHIPS = [
  { id: 'scout',  name: 'SCOUT',  cost: 0,     line: 'Balanced. No tricks.',              mods: {} },
  { id: 'wraith', name: 'WRAITH', cost: 2500,  line: 'Slow gun. Slow, dodgeable echoes.',  mods: { fireCd: 0.26, echoSpeedMul: 0.60 } },
  { id: 'lance',  name: 'LANCE',  cost: 9000,  line: 'Shots pierce. Echoes bounce twice.', mods: { pierce: 2, echoBounces: 2 } },
  { id: 'vector', name: 'VECTOR', cost: 20000, line: 'Rapid fire. Echoes never bounce.',   mods: { fireCd: 0.11, echoSpeedMul: 1.15, echoBounces: 0 } },
];

export const shipById = (id) => SHIPS.find((s) => s.id === id) || SHIPS[0];
export const ownedShips = () => save.get('owned') || ['scout'];
export const currentShip = () => shipById(save.get('ship') || 'scout');

export function buyShip(id) {
  const s = shipById(id);
  const owned = ownedShips();
  if (owned.indexOf(id) >= 0) return { ok: false, reason: 'owned' };
  if (save.get('coins') < s.cost) return { ok: false, reason: 'coins' };
  save.patch({ coins: save.get('coins') - s.cost, owned: owned.concat([id]), ship: id });
  return { ok: true };
}

export function selectShip(id) {
  if (ownedShips().indexOf(id) >= 0) save.set('ship', id);
}

// ---------- dates ----------

export function todayKey(d) {
  d = d || new Date();
  const p = (n) => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function yesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayKey(d);
}

// Deterministic per-day RNG so the daily challenge and daily missions are
// identical for every player without needing a server.
export function seedFrom(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- daily streak ----------

export function touchStreak() {
  const today = todayKey();
  const last = save.get('lastPlayDay');
  if (last === today) return save.get('streak') || 1;
  const streak = last === yesterdayKey() ? (save.get('streak') || 0) + 1 : 1;
  save.patch({ lastPlayDay: today, streak });
  return streak;
}

// ---------- daily missions ----------

const MISSION_POOL = [
  { id: 'survive',   text: (n) => 'Survive ' + n + 's in one run',        goals: [45, 60, 75],     reward: 250, stat: 'time' },
  { id: 'echokills', text: (n) => 'Get ' + n + ' echo kills',             goals: [10, 16, 24],     reward: 350, stat: 'echoKills' },
  { id: 'kills',     text: (n) => 'Destroy ' + n + ' enemies',            goals: [60, 100, 150],   reward: 250, stat: 'kills' },
  { id: 'score',     text: (n) => 'Score ' + n.toLocaleString() + ' in one run', goals: [6000, 12000, 20000], reward: 300, stat: 'score' },
  { id: 'debt',      text: (n) => 'End a run holding ' + n + ' echo debt', goals: [30, 45, 60],    reward: 300, stat: 'debt' },
  { id: 'runs',      text: (n) => 'Play ' + n + ' runs today',            goals: [3, 5, 8],        reward: 200, stat: 'runs' },
];

export function dailyMissions() {
  const today = todayKey();
  const cur = save.get('missions');
  if (cur && cur.date === today) return cur;

  const rnd = mulberry32(seedFrom('missions-' + today));
  const pool = MISSION_POOL.slice();
  const list = [];
  for (let i = 0; i < 3 && pool.length; i++) {
    const m = pool.splice((rnd() * pool.length) | 0, 1)[0];
    const goal = m.goals[(rnd() * m.goals.length) | 0];
    list.push({ id: m.id, stat: m.stat, goal, prog: 0, done: false, reward: m.reward, text: m.text(goal) });
  }
  const fresh = { date: today, list, claimed: 0 };
  save.set('missions', fresh);
  return fresh;
}

// Called once at the end of every run with that run's totals.
export function applyRun(stats) {
  const m = dailyMissions();
  let coins = 0;
  const completed = [];
  for (const t of m.list) {
    if (t.done) continue;
    // "runs" accumulates across the day; everything else is a single-run best.
    const v = t.stat === 'runs' ? t.prog + 1 : Math.max(t.prog, stats[t.stat] || 0);
    t.prog = v;
    if (v >= t.goal) { t.done = true; coins += t.reward; completed.push(t); }
  }
  if (coins) save.set('coins', save.get('coins') + coins);
  save.set('missions', m);
  return { coins, completed };
}
