// Headless balance bot. Paste-able into the page console; used by the automated
// balance sweep. Plays with a simple threat-field policy: run from enemies,
// live echoes and telegraphed echo origins; shoot only when a target is in the
// aim cone. Roughly equivalent to a competent-but-not-expert human.
export function makeBot(game, CFG) {
  const TAU = Math.PI * 2;
  return function botFrame() {
    const p = game.player, a = game.arena;
    let fx = 0, fy = 0;
    const push = (x, y, w, range) => {
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > range) return;
      const k = w * (1 - d / range) / d;
      fx += dx * k; fy += dy * k;
    };
    for (const e of game.enemies) push(e.x, e.y, 1.0, 220);
    for (const e of game.echoes) { push(e.x, e.y, 1.9, 150); push(e.x + e.vx * 0.25, e.y + e.vy * 0.25, 1.5, 130); }
    for (const r of game.records) if (r.tu !== undefined && r.tu < 1.1) push(r.x, r.y, 2.2, 120);
    push(a.x0, p.y, 1.4, 110); push(a.x1, p.y, 1.4, 110);
    push(p.x, a.y0, 1.4, 110); push(p.x, a.y1, 1.4, 110);

    let tgt = null, bd = 1e9;
    for (const e of game.enemies) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; tgt = e; } }

    const threat = Math.hypot(fx, fy);
    let mx, my;
    if (threat > 0.02) { mx = fx / threat; my = fy / threat; }
    else if (tgt) { const ang = Math.atan2(tgt.y - p.y, tgt.x - p.x); mx = Math.cos(ang); my = Math.sin(ang); }
    else { mx = Math.cos(game.elapsed); my = Math.sin(game.elapsed * 1.3); }

    game.input.dx = mx * 8;
    game.input.dy = my * 8;

    if (p.cd <= 0 && tgt && bd < 430) {
      let d = Math.atan2(tgt.y - p.y, tgt.x - p.x) - p.ang;
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      if (Math.abs(d) < CFG.player.autoAimArc * 0.9) game.input.tapped = true;
    }
  };
}
