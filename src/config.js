// Tuning constants. Single source of truth so balance passes are one-file edits.
export const CFG = {
  W: 540,            // logical world width; height derives from device aspect
  minH: 800,
  maxH: 1180,
  padSide: 14,
  padTop: 104,       // HUD band
  padBottom: 30,

  loopPeriod: 6.0,   // seconds per echo loop ("pulse")
  telegraph: 0.5,    // warning time before an echo spawns
  maxRecords: 220,   // hard cap on remembered shots (perf guard)

  player: {
    r: 11,
    dragSens: 1.55,        // world px per screen px of finger travel
    fireCd: 0.16,
    bulletSpeed: 690,
    bulletR: 4.5,
    bulletLife: 1.7,
    autoAimArc: 0.42,      // half-arc in radians for soft aim assist
    autoAimRange: 470,
    iframesOnRevive: 2.2,
  },

  echo: {
    speedMul: 0.80,
    r: 5.5,
    life: 3.8,
    bounces: 1,            // echoes bounce once off arena walls
  },

  spawn: {
    startInterval: 1.75,
    minInterval: 0.42,
    rampTime: 95,          // seconds to reach max pressure
    maxEnemies: 44,
  },

  score: { perSecond: 10, perKill: 55, comboWindow: 1.7, comboCap: 15, comboCapNormal: 5 },
};

export const COL = {
  bg: '#06070f',
  grid: 'rgba(56,242,255,0.045)',
  wall: '#1d4a58',
  player: '#38f2ff',
  shot: '#9bfaff',
  echo: '#ff2fb0',
  drifter: '#ff8a3d',
  rusher: '#ff3b5c',
  splitter: '#b26bff',
  orbiter: '#4dffa8',
  text: '#eaf6ff',
  dim: '#6f93a8',
};

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export function angDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
