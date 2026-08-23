// Fully procedural audio. No sample files -> zero licensing risk, ~0 KB download.
import * as save from './save.js';

let ctx = null;
let master = null;
let musicGain = null;
let noiseBuf = null;
let started = false;

export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = save.get('muted') ? 0 : 0.55;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.30;
  musicGain.connect(master);

  const n = ctx.sampleRate * 0.6;
  noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  started = true;
}

export function setMuted(m) {
  save.set('muted', m);
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.02);
}
export function isMuted() { return !!save.get('muted'); }

function tone({ type = 'square', f0, f1, dur, vol = 0.25, delay = 0, dest = null }) {
  if (!started) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise({ dur = 0.18, vol = 0.25, hp = 400, lp = 6000, delay = 0 }) {
  if (!started) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const hpF = ctx.createBiquadFilter(); hpF.type = 'highpass'; hpF.frequency.value = hp;
  const lpF = ctx.createBiquadFilter(); lpF.type = 'lowpass'; lpF.frequency.value = lp;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(hpF); hpF.connect(lpF); lpF.connect(g); g.connect(master);
  s.start(t); s.stop(t + dur + 0.02);
}

export const sfx = {
  shoot() { tone({ type: 'square', f0: 880, f1: 300, dur: 0.09, vol: 0.16 }); },
  echoSpawn() { tone({ type: 'sine', f0: 1500, f1: 900, dur: 0.13, vol: 0.10 }); },
  echoWarn() { tone({ type: 'triangle', f0: 300, f1: 420, dur: 0.10, vol: 0.05 }); },
  kill() { noise({ dur: 0.16, vol: 0.20, hp: 700, lp: 8000 }); tone({ type: 'square', f0: 420, f1: 120, dur: 0.10, vol: 0.09 }); },
  killEcho() { noise({ dur: 0.2, vol: 0.22, hp: 500, lp: 9000 }); tone({ type: 'sawtooth', f0: 600, f1: 160, dur: 0.16, vol: 0.10 }); },
  hurt() {
    tone({ type: 'sawtooth', f0: 320, f1: 45, dur: 0.85, vol: 0.30 });
    noise({ dur: 0.5, vol: 0.22, hp: 120, lp: 2200 });
  },
  pulse(loopIndex) {
    // Downbeat on every echo loop. Rises in pitch as pressure builds.
    tone({ type: 'sine', f0: 120, f1: 46, dur: 0.34, vol: 0.30 });
    tone({ type: 'triangle', f0: 300 + Math.min(loopIndex, 10) * 14, f1: 150, dur: 0.18, vol: 0.07 });
  },
  ui() { tone({ type: 'triangle', f0: 660, f1: 990, dur: 0.07, vol: 0.14 }); },
  reward() {
    [523, 659, 784, 1046].forEach((f, i) =>
      tone({ type: 'triangle', f0: f, f1: f, dur: 0.16, vol: 0.13, delay: i * 0.07 }));
  },
};

// --- ambient music: arpeggio locked to the echo loop so the beat IS the mechanic ---
const SCALE = [110, 130.81, 164.81, 196, 220, 261.63, 329.63, 392];
let musicTimer = null;
let step = 0;

export function startMusic() {
  if (!started || musicTimer) return;
  step = 0;
  const stepDur = 6.0 / 16; // 16 notes per echo loop
  musicTimer = setInterval(() => {
    const i = step % 16;
    const n = SCALE[(i * 3) % SCALE.length];
    tone({ type: 'sine', f0: n, f1: n, dur: stepDur * 0.9, vol: i % 4 === 0 ? 0.16 : 0.07, dest: musicGain });
    step++;
  }, stepDur * 1000);
}

export function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}
