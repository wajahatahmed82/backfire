import { CFG, COL, TAU, clamp } from './config.js';

// Neon look = two passes per shape (wide translucent halo + bright core).
// Cheaper and more consistent on iOS than canvas shadowBlur.

function poly(g, x, y, r, sides, rot, fill, stroke, lw) {
  g.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.closePath();
  if (fill) g.fill();
  if (stroke) { g.lineWidth = lw || 2; g.stroke(); }
}

export function render(g, game, view, dtAcc) {
  const a = game.arena;
  const fx = game.fx;

  g.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  g.clearRect(-4, -4, view.w + 8, view.h + 8);

  g.fillStyle = COL.bg;
  g.fillRect(-4, -4, view.w + 8, view.h + 8);

  g.save();
  g.translate(fx.shakeX, fx.shakeY);

  drawArena(g, a, game);
  drawTelegraphs(g, game);
  drawEnemies(g, game);
  drawEchoes(g, game);
  drawBullets(g, game);
  drawParticles(g, fx);
  if (game.player.alive) drawPlayer(g, game);
  drawRings(g, fx);
  drawTexts(g, fx);

  g.restore();

  drawHUD(g, game, view);

  if (fx.flash > 0) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = fx.flash;
    g.fillStyle = fx.flashCol;
    g.fillRect(-4, -4, view.w + 8, view.h + 8);
    g.restore();
  }
}

function drawArena(g, a, game) {
  const w = a.x1 - a.x0, h = a.y1 - a.y0;

  g.save();
  g.beginPath();
  g.rect(a.x0, a.y0, w, h);
  g.clip();

  // grid drifts with the echo loop so the arena breathes on the beat
  const p = game.loopT / CFG.loopPeriod;
  const step = 45;
  g.strokeStyle = COL.grid;
  g.lineWidth = 1;
  g.beginPath();
  for (let x = a.x0 - step + (p * step); x < a.x1 + step; x += step) { g.moveTo(x, a.y0); g.lineTo(x, a.y1); }
  for (let y = a.y0 - step + (p * step); y < a.y1 + step; y += step) { g.moveTo(a.x0, y); g.lineTo(a.x1, y); }
  g.stroke();
  g.restore();

  // border, brightening as the pulse approaches
  const heat = Math.pow(p, 4);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.16 + heat * 0.5;
  g.strokeStyle = COL.echo;
  g.lineWidth = 6;
  g.strokeRect(a.x0, a.y0, w, h);
  g.restore();

  g.strokeStyle = COL.wall;
  g.lineWidth = 2;
  g.strokeRect(a.x0, a.y0, w, h);
}

function drawTelegraphs(g, game) {
  const T = CFG.telegraph;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const r of game.records) {
    if (r.tu === undefined || r.tu > T) continue;
    const k = 1 - r.tu / T;              // 0 -> 1 as it is about to fire
    const alpha = 0.25 + k * 0.75;
    g.strokeStyle = COL.echo;
    g.fillStyle = COL.echo;

    // ring collapsing inward: reads as "something is arriving here"
    g.globalAlpha = alpha * 0.55;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(r.x, r.y, 8 + (1 - k) * 46, 0, TAU);
    g.stroke();

    // diamond core, growing and brightening
    g.globalAlpha = alpha;
    g.lineWidth = 2.5;
    poly(g, r.x, r.y, 7 + k * 6, 4, 0, false, true, 2.5);

    // firing direction so the shot can be dodged sideways, not just away
    g.globalAlpha = alpha * 0.9;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(r.x + Math.cos(r.ang) * 10, r.y + Math.sin(r.ang) * 10);
    g.lineTo(r.x + Math.cos(r.ang) * (18 + k * 34), r.y + Math.sin(r.ang) * (18 + k * 34));
    g.stroke();
  }
  g.restore();
}

function drawEchoes(g, game) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = COL.echo;
  g.globalAlpha = 0.18;
  g.beginPath();
  for (const e of game.echoes) { g.moveTo(e.x + e.r * 3.2, e.y); g.arc(e.x, e.y, e.r * 3.2, 0, TAU); }
  g.fill();
  // long comet streak so direction is readable at a glance and in a 20s clip
  g.globalAlpha = 0.35;
  g.lineCap = 'round';
  g.lineWidth = 9;
  g.strokeStyle = COL.echo;
  g.beginPath();
  for (const e of game.echoes) {
    g.moveTo(e.x - e.vx * 0.055, e.y - e.vy * 0.055);
    g.lineTo(e.x, e.y);
  }
  g.stroke();
  g.globalAlpha = 0.8;
  g.lineWidth = 3.5;
  g.beginPath();
  for (const e of game.echoes) {
    g.moveTo(e.x - e.vx * 0.028, e.y - e.vy * 0.028);
    g.lineTo(e.x, e.y);
  }
  g.stroke();
  g.lineCap = 'butt';

  // spinning diamond shell marks these as returned shots, not enemy fire
  const spin = performance.now() / 190;
  g.globalAlpha = 0.85;
  g.lineWidth = 1.6;
  for (const e of game.echoes) poly(g, e.x, e.y, e.r + 4.5, 4, spin, false, true, 1.6);

  g.globalAlpha = 1;
  g.fillStyle = '#ffe3f4';
  g.beginPath();
  for (const e of game.echoes) { g.moveTo(e.x + e.r, e.y); g.arc(e.x, e.y, e.r, 0, TAU); }
  g.fill();
  g.restore();
}

function drawBullets(g, game) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = COL.shot;
  g.globalAlpha = 0.5;
  g.lineWidth = 5;
  g.beginPath();
  for (const b of game.bullets) {
    const s = 0.018;
    g.moveTo(b.x - b.vx * s, b.y - b.vy * s);
    g.lineTo(b.x, b.y);
  }
  g.stroke();
  g.globalAlpha = 1;
  g.lineWidth = 2;
  g.strokeStyle = '#ffffff';
  g.beginPath();
  for (const b of game.bullets) {
    const s = 0.010;
    g.moveTo(b.x - b.vx * s, b.y - b.vy * s);
    g.lineTo(b.x, b.y);
  }
  g.stroke();
  g.restore();
}

function drawEnemies(g, game) {
  const t = performance.now() / 1000;
  for (const e of game.enemies) {
    const pop = Math.min(1, e.age * 6);
    const r = e.r * (0.4 + 0.6 * pop);

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.13;
    g.fillStyle = e.color;
    g.beginPath(); g.arc(e.x, e.y, r * 2.0, 0, TAU); g.fill();
    g.restore();

    g.fillStyle = 'rgba(6,7,15,0.92)';
    g.strokeStyle = e.color;
    g.lineWidth = 3;
    g.globalAlpha = pop;

    if (e.type === 'drifter') {
      poly(g, e.x, e.y, r, 4, t * 1.1 + e.phase, true, true, 2.5);
    } else if (e.type === 'shard') {
      poly(g, e.x, e.y, r, 3, t * 3 + e.phase, true, true, 2);
    } else if (e.type === 'splitter') {
      poly(g, e.x, e.y, r, 6, t * 0.6 + e.phase, true, true, 2.5);
      g.beginPath(); g.arc(e.x, e.y, r * 0.45, 0, TAU); g.stroke();
    } else if (e.type === 'orbiter') {
      g.beginPath(); g.arc(e.x, e.y, r, 0, TAU); g.fill(); g.stroke();
      const oa = t * 3 + e.phase;
      g.fillStyle = e.color;
      g.beginPath(); g.arc(e.x + Math.cos(oa) * r * 1.9, e.y + Math.sin(oa) * r * 1.9, 2.6, 0, TAU); g.fill();
    } else if (e.type === 'rusher') {
      const ang = e.state === 1 ? Math.atan2(e.vy, e.vx)
        : Math.atan2(game.player.y - e.y, game.player.x - e.x);
      g.save();
      g.translate(e.x, e.y);
      g.rotate(ang);
      g.beginPath();
      g.moveTo(r * 1.5, 0); g.lineTo(-r, r * 0.9); g.lineTo(-r * 0.4, 0); g.lineTo(-r, -r * 0.9);
      g.closePath();
      g.fill(); g.lineWidth = 2.5; g.stroke();
      g.restore();
      if (e.state === 0) {
        // wind-up telegraph: charge ring + aim line
        const k = clamp(1 - e.t / 0.9, 0, 1);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.35 + k * 0.35;
        g.strokeStyle = e.color;
        g.lineWidth = 2;
        g.beginPath(); g.arc(e.x, e.y, r + 16 - k * 13, 0, TAU); g.stroke();
        g.globalAlpha = 0.18 + k * 0.3;
        g.beginPath();
        g.moveTo(e.x, e.y);
        g.lineTo(e.x + Math.cos(ang) * 200 * k, e.y + Math.sin(ang) * 200 * k);
        g.stroke();
        g.restore();
      }
    }
    g.globalAlpha = 1;
  }
}

function drawPlayer(g, game) {
  const p = game.player;
  const inv = p.iframes > 0 && (performance.now() / 70 | 0) % 2 === 0;

  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.5;
  g.strokeStyle = COL.player;
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 1; i < p.trail.length; i++) {
    const q = p.trail[i];
    g.globalAlpha = 0.04 * i;
    if (i === 1) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y);
  }
  g.stroke();
  g.globalAlpha = 0.20;
  g.fillStyle = COL.player;
  g.beginPath(); g.arc(p.x, p.y, CFG.player.r * 1.9, 0, TAU); g.fill();
  g.restore();

  if (inv) return;

  // Drawn larger than the collision radius on purpose: a visual that reads
  // bigger than the hitbox feels fair, the reverse feels cheap.
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.ang);
  g.scale(1.3, 1.3);
  g.fillStyle = 'rgba(6,7,15,0.9)';
  g.strokeStyle = COL.player;
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(16, 0); g.lineTo(-10, 9); g.lineTo(-5, 0); g.lineTo(-10, -9);
  g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(3, 0, 2.6, 0, TAU); g.fill();
  g.restore();
}

function drawParticles(g, fx) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const p of fx.parts) {
    const k = p.life / p.max;
    g.globalAlpha = k;
    g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.r * k, 0, TAU); g.fill();
  }
  g.restore();
}

function drawRings(g, fx) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const r of fx.rings) {
    const k = 1 - r.life / r.max;
    g.globalAlpha = (1 - k) * 0.85;
    g.strokeStyle = r.color;
    g.lineWidth = r.width * (1 - k) + 0.5;
    g.beginPath();
    g.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * k, 0, TAU);
    g.stroke();
  }
  g.restore();
}

function drawTexts(g, fx) {
  g.save();
  g.textAlign = 'center';
  for (const t of fx.texts) {
    const k = t.life / t.max;
    g.globalAlpha = Math.min(1, k * 1.6);
    g.fillStyle = t.color;
    g.font = '800 ' + t.size + 'px "Avenir Next",Helvetica,Arial,sans-serif';
    g.fillText(t.str, t.x, t.y);
  }
  g.restore();
}

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
}

function drawHUD(g, game, view) {
  const a = game.arena;
  const top = view.safeTop;

  g.save();
  g.textAlign = 'center';

  g.fillStyle = COL.text;
  g.font = '800 40px "Avenir Next",Helvetica,Arial,sans-serif';
  g.fillText(fmtTime(game.elapsed), view.w / 2, top + 44);

  g.fillStyle = COL.player;
  g.font = '800 20px "Avenir Next",Helvetica,Arial,sans-serif';
  g.fillText(Math.floor(game.score).toLocaleString(), view.w / 2, top + 68);

  // echo debt: the number that makes players sweat
  const n = game.records.length;
  const danger = clamp(n / 60, 0, 1);
  g.textAlign = 'left';
  g.fillStyle = COL.dim;
  g.font = '700 10px "Avenir Next",Helvetica,Arial,sans-serif';
  g.fillText('ECHO DEBT', a.x0 + 2, top + 30);
  g.fillStyle = danger > 0.6 ? COL.echo : COL.text;
  g.font = '800 22px "Avenir Next",Helvetica,Arial,sans-serif';
  g.fillText(String(n), a.x0 + 2, top + 54);

  g.textAlign = 'right';
  g.fillStyle = COL.dim;
  g.font = '700 10px "Avenir Next",Helvetica,Arial,sans-serif';
  g.fillText('KILLS', a.x1 - 2, top + 30);
  g.fillStyle = COL.text;
  g.font = '800 22px "Avenir Next",Helvetica,Arial,sans-serif';
  g.fillText(String(game.kills), a.x1 - 2, top + 54);

  if (game.combo >= 3) {
    g.textAlign = 'right';
    g.fillStyle = COL.echo;
    g.font = '800 15px "Avenir Next",Helvetica,Arial,sans-serif';
    g.fillText('x' + game.combo, a.x1 - 2, top + 74);
  }

  // pulse bar: how long until every past shot fires again
  const p = game.loopT / CFG.loopPeriod;
  const by = a.y0 - 12;
  const bw = a.x1 - a.x0;
  g.fillStyle = 'rgba(255,255,255,0.08)';
  g.fillRect(a.x0, by, bw, 4);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = COL.echo;
  g.globalAlpha = 0.55 + Math.pow(p, 5) * 0.45;
  g.fillRect(a.x0, by, bw * p, 4);
  g.restore();

  if (game.hint) {
    const k = clamp(game.hintT, 0, 1);
    g.globalAlpha = k;
    g.textAlign = 'center';
    g.fillStyle = COL.text;
    g.font = '800 20px "Avenir Next",Helvetica,Arial,sans-serif';
    g.fillText(game.hint, view.w / 2, (a.y0 + a.y1) / 2 - 120);
    g.globalAlpha = 1;
  }

  g.restore();
}
