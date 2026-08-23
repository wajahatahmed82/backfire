import { TAU, rand } from './config.js';

export class FX {
  constructor() {
    this.parts = [];
    this.rings = [];
    this.texts = [];
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flash = 0;
    this.flashCol = '#ffffff';
  }

  burst(x, y, color, n = 12, speed = 220, life = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(speed * 0.35, speed);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color, r: rand(1.5, 3.4) });
    }
  }

  ring(x, y, color, r0 = 6, r1 = 60, life = 0.4, width = 3) {
    this.rings.push({ x, y, color, r0, r1, life, max: life, width });
  }

  // bounds are supplied by the caller so text near a wall stays readable
  text(x, y, str, color = '#eaf6ff', life = 0.8, size = 18, bounds = null) {
    if (bounds) {
      const half = str.length * size * 0.32;
      x = Math.max(bounds.x0 + half, Math.min(bounds.x1 - half, x));
      y = Math.max(bounds.y0 + size, Math.min(bounds.y1 - size, y));
    }
    this.texts.push({ x, y, str, color, life, max: life, size, vy: -46 });
  }

  addShake(v) { this.shake = Math.min(26, this.shake + v); }
  addFlash(v, col = '#ffffff') { this.flash = Math.min(0.7, this.flash + v); this.flashCol = col; }

  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.93; p.vy *= 0.93;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { this.texts.splice(i, 1); continue; }
      t.y += t.vy * dt; t.vy *= 0.92;
    }
    this.shake *= Math.pow(0.0016, dt);
    if (this.shake < 0.15) this.shake = 0;
    this.shakeX = (Math.random() * 2 - 1) * this.shake;
    this.shakeY = (Math.random() * 2 - 1) * this.shake;
    this.flash = Math.max(0, this.flash - dt * 2.4);
  }

  clear() { this.parts.length = 0; this.rings.length = 0; this.texts.length = 0; this.shake = 0; this.flash = 0; }
}
