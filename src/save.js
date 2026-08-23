const KEY = 'backfire.save.v1';

const DEFAULTS = {
  best: 0,
  ship: 'scout',
  owned: ['scout'],
  missions: null,
  streak: 0,
  lastPlayDay: null,
  echoKillsTotal: 0,
  bestTime: 0,
  runs: 0,
  totalKills: 0,
  coins: 0,
  muted: false,
  seenDrag: false,
  seenTap: false,
  seenEcho: false,
};

let data = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch (e) {
    return { ...DEFAULTS };
  }
}

export function get(k) { return data[k]; }
export function all() { return data; }

export function set(k, v) {
  data[k] = v;
  flush();
}

export function patch(obj) {
  Object.assign(data, obj);
  flush();
}

let pending = false;
function flush() {
  if (pending) return;
  pending = true;
  // Batch writes: localStorage is sync and can jank a frame on older devices.
  setTimeout(() => {
    pending = false;
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode / quota */ }
  }, 0);
}

export function resetAll() {
  data = { ...DEFAULTS };
  flush();
}
