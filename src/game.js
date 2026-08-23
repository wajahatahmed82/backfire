import { CFG, COL, TAU, clamp, lerp, rand, angDelta } from './config.js';
import { FX } from './fx.js';
import * as audio from './audio.js';
import * as save from './save.js';
import * as meta from './meta.js';

export const STATE = { MENU: 'menu', PLAY: 'play', DEAD: 'dead' };

export class Game {
  constructor(view, input) {
    this.view = view;
    this.input = input;
    this.fx = new FX();
    this.state = STATE.MENU;
    this.timeScale = 1;
    this.onStateChange = () => {};
    this.reset();
  }

  get arena() {
    return {
      x0: CFG.padSide,
      y0: CFG.padTop,
      x1: this.view.w - CFG.padSide,
      y1: this.view.h - CFG.padBottom,
    };
  }

  reset() {
    const a = this.arena;
    this.player = {
      x: (a.x0 + a.x1) / 2,
      y: (a.y0 + a.y1) / 2 + 120,
      ang: -Math.PI / 2,
      alive: true,
      moved: 0,
      trailTick: 0,
      cd: 0,
      iframes: 0,
      trail: [],
    };
    this.bullets = [];
    this.echoes = [];
    this.enemies = [];
    this.records = [];
    this.loopT = 0;
    this.loopIndex = 0;
    this.elapsed = 0;
    this.score = 0;
    this.kills = 0;
    this.shotsFired = 0;
    this.combo = 0;
    this.comboT = 0;
    this.spawnT = 1.1;
    this.secondWindUsed = false;
    this.deathCause = '';
    this.newBest = false;
    this.timeScale = 1;
    this.hint = null;
    this.hintT = 0;
    this.echoKills = 0;

    const mods = meta.currentShip().mods;
    this.mod = {
      fireCd: mods.fireCd || CFG.player.fireCd,
      echoSpeedMul: mods.echoSpeedMul || CFG.echo.speedMul,
      // note: 0 is a meaningful value here, so check for undefined not falsiness
      echoBounces: mods.echoBounces === undefined ? CFG.echo.bounces : mods.echoBounces,
      pierce: mods.pierce || 0,
    };
    this.fx.clear();
  }

  start() {
    this.reset();
    this.state = STATE.PLAY;
    this.input.reset();
    meta.touchStreak();
    audio.unlock();
    audio.startMusic();
    this.onStateChange(this.state);
  }

  toMenu() {
    this.state = STATE.MENU;
    audio.stopMusic();
    this.onStateChange(this.state);
  }

  secondWind() {
    if (this.state !== STATE.DEAD || this.secondWindUsed) return;
    this.secondWindUsed = true;
    this.state = STATE.PLAY;
    this.player.alive = true;
    this.player.iframes = CFG.player.iframesOnRevive;
    for (const e of this.enemies) this.fx.burst(e.x, e.y, e.color, 8, 200, 0.4);
    this.enemies.length = 0;
    this.echoes.length = 0;
    this.timeScale = 1;
    this.fx.ring(this.player.x, this.player.y, COL.player, 10, 320, 0.6, 5);
    this.fx.addFlash(0.35, COL.player);
    audio.sfx.reward();
    audio.startMusic();
    this.onStateChange(this.state);
  }

  update(dtRaw) {
    const dt = dtRaw * this.timeScale;
    this.fx.update(dtRaw);

    if (this.hintT > 0) {
      this.hintT -= dtRaw;
      if (this.hintT <= 0) this.hint = null;
    }

    if (this.state !== STATE.PLAY) {
      this.input.consume();
      if (this.state === STATE.DEAD) this.timeScale = lerp(this.timeScale, 0.001, 1 - Math.pow(0.02, dtRaw));
      this.updateBullets(dtRaw * 0.25);
      return;
    }

    this.timeScale = lerp(this.timeScale, 1, 1 - Math.pow(0.005, dtRaw));
    this.elapsed += dt;
    this.score += CFG.score.perSecond * dt * (1 + this.combo * 0.05);

    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    if (this.player.iframes > 0) this.player.iframes -= dt;

    this.updateLoop(dt);
    this.updatePlayer(dt);
    this.updateBullets(dt);
    this.updateEnemies(dt);
    this.updateSpawner(dt);
    this.collide();
    this.onboarding();
  }

  // ---------- echo loop: the core mechanic ----------

  updateLoop(dt) {
    this.loopT += dt;
    if (this.loopT >= CFG.loopPeriod) {
      this.loopT -= CFG.loopPeriod;
      this.loopIndex++;
      audio.sfx.pulse(this.loopIndex);
      this.fx.ring(this.player.x, this.player.y, 'rgba(255,47,176,0.5)', 20, 460, 0.5, 2);
    }

    const P = CFG.loopPeriod;
    for (const r of this.records) {
      let tu = r.t - this.loopT;
      const nextLoop = r.firedLoop >= this.loopIndex;
      if (tu < 0 || nextLoop) tu += P;
      r.tu = tu;

      const warnKey = this.loopIndex + (nextLoop ? 1 : 0);
      if (tu <= CFG.telegraph && r.warnedLoop !== warnKey) {
        r.warnedLoop = warnKey;
        if (this.records.length < 26) audio.sfx.echoWarn();
      }

      if (r.firedLoop < this.loopIndex && r.t <= this.loopT) {
        r.firedLoop = this.loopIndex;
        this.spawnEcho(r);
      }
    }
  }

  spawnEcho(r) {
    const sp = CFG.player.bulletSpeed * this.mod.echoSpeedMul;
    this.echoes.push({
      x: r.x, y: r.y,
      vx: Math.cos(r.ang) * sp,
      vy: Math.sin(r.ang) * sp,
      r: CFG.echo.r,
      life: CFG.echo.life,
      bounces: this.mod.echoBounces,
    });
    this.fx.ring(r.x, r.y, COL.echo, 4, 26, 0.22, 2);
    if (this.echoes.length < 30) audio.sfx.echoSpawn();

    if (!save.get('seenEcho')) {
      save.set('seenEcho', true);
      this.timeScale = 0.22;
      this.showHint('YOUR SHOT CAME BACK', 2.0);
    }
  }

  // ---------- player ----------

  updatePlayer(dt) {
    const p = this.player;
    const inp = this.input.consume();
    const a = this.arena;
    const s = CFG.player.dragSens / this.view.cssScale;

    if (inp.dx || inp.dy) {
      const mx = inp.dx * s;
      const my = inp.dy * s;
      p.x += mx;
      p.y += my;
      const m = Math.hypot(mx, my);
      p.moved += m;
      if (m > 0.6) {
        const target = Math.atan2(my, mx);
        p.ang += angDelta(p.ang, target) * clamp(m * 0.09, 0.12, 0.55);
      }
    }

    p.x = clamp(p.x, a.x0 + CFG.player.r, a.x1 - CFG.player.r);
    p.y = clamp(p.y, a.y0 + CFG.player.r, a.y1 - CFG.player.r);

    p.trailTick = (p.trailTick + 1) % 2;
    if (p.trailTick === 0) {
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 12) p.trail.shift();
    }

    p.cd -= dt;
    if (inp.tap && p.cd <= 0) this.fire();
  }

  fire() {
    const p = this.player;
    p.cd = this.mod.fireCd;

    let ang = p.ang;
    let best = null, bestD = Infinity;
    for (const e of this.enemies) {
      const dx = e.x - p.x, dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > CFG.player.autoAimRange) continue;
      if (Math.abs(angDelta(p.ang, Math.atan2(dy, dx))) > CFG.player.autoAimArc) continue;
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best) ang = Math.atan2(best.y - p.y, best.x - p.x);

    this.bullets.push({
      x: p.x, y: p.y,
      vx: Math.cos(ang) * CFG.player.bulletSpeed,
      vy: Math.sin(ang) * CFG.player.bulletSpeed,
      r: CFG.player.bulletR,
      life: CFG.player.bulletLife,
      pierce: this.mod.pierce,
    });

    const rec = { t: this.loopT, x: p.x, y: p.y, ang, firedLoop: this.loopIndex, warnedLoop: -1, tu: 99 };
    this.records.push(rec);
    if (this.records.length > CFG.maxRecords) this.records.shift();

    this.shotsFired++;
    this.fx.burst(p.x + Math.cos(ang) * 14, p.y + Math.sin(ang) * 14, COL.shot, 4, 150, 0.18);
    this.fx.addShake(1.2);
    audio.sfx.shoot();
    if (!save.get('seenTap')) save.set('seenTap', true);
  }

  updateBullets(dt) {
    const a = this.arena;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < a.x0 || b.x > a.x1 || b.y < a.y0 || b.y > a.y1) {
        this.fx.burst(clamp(b.x, a.x0, a.x1), clamp(b.y, a.y0, a.y1), COL.shot, 3, 90, 0.16);
        this.bullets.splice(i, 1);
      }
    }

    for (let i = this.echoes.length - 1; i >= 0; i--) {
      const e = this.echoes[i];
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.life -= dt;
      let dead = e.life <= 0;
      if (!dead) {
        if (e.x < a.x0 + e.r || e.x > a.x1 - e.r) {
          if (e.bounces-- > 0) { e.vx *= -1; e.x = clamp(e.x, a.x0 + e.r, a.x1 - e.r); this.fx.burst(e.x, e.y, COL.echo, 4, 120, 0.2); }
          else dead = true;
        }
        if (e.y < a.y0 + e.r || e.y > a.y1 - e.r) {
          if (e.bounces-- > 0) { e.vy *= -1; e.y = clamp(e.y, a.y0 + e.r, a.y1 - e.r); this.fx.burst(e.x, e.y, COL.echo, 4, 120, 0.2); }
          else dead = true;
        }
      }
      if (dead) this.echoes.splice(i, 1);
    }
  }

  // ---------- enemies ----------

  get difficulty() { return clamp(this.elapsed / CFG.spawn.rampTime, 0, 1); }

  updateSpawner(dt) {
    if (this.enemies.length >= CFG.spawn.maxEnemies) return;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    const d = this.difficulty;
    this.spawnT = lerp(CFG.spawn.startInterval, CFG.spawn.minInterval, d) * rand(0.8, 1.2);
    this.spawnEnemy();
    if (d > 0.55 && Math.random() < 0.35) this.spawnEnemy();
  }

  edgePoint() {
    const a = this.arena;
    const side = (Math.random() * 4) | 0;
    const m = 26;
    if (side === 0) return { x: rand(a.x0, a.x1), y: a.y0 + m };
    if (side === 1) return { x: rand(a.x0, a.x1), y: a.y1 - m };
    if (side === 2) return { x: a.x0 + m, y: rand(a.y0, a.y1) };
    return { x: a.x1 - m, y: rand(a.y0, a.y1) };
  }

  spawnEnemy(type, at) {
    const t = this.elapsed;
    if (!type) {
      const pool = ['drifter'];
      if (t > 12) pool.push('rusher');
      if (t > 30) pool.push('splitter', 'drifter');
      if (t > 50) pool.push('orbiter');
      if (t > 70) pool.push('rusher', 'orbiter');
      type = pool[(Math.random() * pool.length) | 0];
    }
    const p = at || this.edgePoint();
    const d = this.difficulty;
    const e = { x: p.x, y: p.y, vx: 0, vy: 0, type, age: 0, phase: rand(0, TAU), state: 0, t: 0, r: 12, speed: 80, color: COL.drifter };
    if (type === 'drifter') { e.r = 13; e.speed = lerp(62, 108, d); e.color = COL.drifter; }
    if (type === 'shard') { e.r = 8; e.speed = lerp(115, 155, d); e.color = COL.splitter; }
    if (type === 'rusher') { e.r = 12; e.speed = lerp(330, 430, d); e.color = COL.rusher; e.t = 0.9; }
    if (type === 'splitter') { e.r = 16; e.speed = lerp(46, 74, d); e.color = COL.splitter; }
    if (type === 'orbiter') { e.r = 9; e.speed = lerp(120, 165, d); e.color = COL.orbiter; }
    this.enemies.push(e);
    this.fx.ring(p.x, p.y, e.color, 4, 34, 0.3, 2);
  }

  updateEnemies(dt) {
    const p = this.player;
    const a = this.arena;
    for (const e of this.enemies) {
      e.age += dt;
      const dx = p.x - e.x, dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (e.type === 'drifter' || e.type === 'shard' || e.type === 'splitter') {
        e.vx = lerp(e.vx, (dx / dist) * e.speed, 1 - Math.pow(0.02, dt));
        e.vy = lerp(e.vy, (dy / dist) * e.speed, 1 - Math.pow(0.02, dt));
      } else if (e.type === 'rusher') {
        e.t -= dt;
        if (e.state === 0) {
          e.vx = 0; e.vy = 0;
          if (e.t <= 0) {
            e.state = 1;
            e.vx = (dx / dist) * e.speed;
            e.vy = (dy / dist) * e.speed;
            e.t = 1.4;
          }
        } else if (e.t <= 0 || e.x <= a.x0 + e.r + 1 || e.x >= a.x1 - e.r - 1 || e.y <= a.y0 + e.r + 1 || e.y >= a.y1 - e.r - 1) {
          e.state = 0; e.t = 0.7;
        }
      } else if (e.type === 'orbiter') {
        const radial = (dist - 150) * 1.6;
        const tang = Math.atan2(dy, dx) + Math.PI / 2;
        e.vx = (dx / dist) * radial + Math.cos(tang) * e.speed;
        e.vy = (dy / dist) * radial + Math.sin(tang) * e.speed;
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.x = clamp(e.x, a.x0 + e.r, a.x1 - e.r);
      e.y = clamp(e.y, a.y0 + e.r, a.y1 - e.r);
    }
  }

  killEnemy(i, byEcho) {
    const e = this.enemies[i];
    this.enemies.splice(i, 1);
    this.kills++;
    if (byEcho) this.echoKills++;
    this.comboT = CFG.score.comboWindow;
    const cap = byEcho ? CFG.score.comboCap : Math.max(this.combo, CFG.score.comboCapNormal);
    this.combo = Math.min(this.combo + (byEcho ? 2 : 1), cap);
    const mult = 1 + this.combo * 0.15 + (byEcho ? 0.5 : 0);
    this.score += Math.round(CFG.score.perKill * mult);

    this.fx.burst(e.x, e.y, e.color, byEcho ? 18 : 12, byEcho ? 300 : 230, 0.55);
    this.fx.ring(e.x, e.y, byEcho ? COL.echo : e.color, 4, byEcho ? 74 : 52, 0.32, 3);
    this.fx.addShake(byEcho ? 4.5 : 2.2);
    // one label per kill: two overlapping strings were unreadable
    const a = this.arena;
    if (byEcho) {
      const label = this.combo >= 3 ? 'ECHO KILL  x' + this.combo : 'ECHO KILL';
      this.fx.text(e.x, e.y - 24, label, COL.echo, 0.9, 15, a);
      audio.sfx.killEcho();
    } else {
      if (this.combo >= 3) this.fx.text(e.x, e.y - 18, 'x' + this.combo, COL.text, 0.7, 16, a);
      audio.sfx.kill();
    }

    if (e.type === 'splitter') {
      for (let k = 0; k < 2; k++) {
        const a2 = rand(0, TAU);
        this.spawnEnemy('shard', { x: e.x + Math.cos(a2) * 18, y: e.y + Math.sin(a2) * 18 });
      }
    }
  }

  collide() {
    const p = this.player;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if ((b.x - e.x) * (b.x - e.x) + (b.y - e.y) * (b.y - e.y) <= (b.r + e.r) * (b.r + e.r)) {
          if (b.pierce > 0) b.pierce--; else this.bullets.splice(i, 1);
          this.killEnemy(j, false);
          if (b.pierce <= 0) break;
        }
      }
    }

    for (let i = this.echoes.length - 1; i >= 0; i--) {
      const b = this.echoes[i];
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if ((b.x - e.x) * (b.x - e.x) + (b.y - e.y) * (b.y - e.y) <= (b.r + e.r) * (b.r + e.r)) {
          this.echoes.splice(i, 1);
          this.killEnemy(j, true);
          break;
        }
      }
    }

    if (p.iframes > 0) return;

    for (let i = this.echoes.length - 1; i >= 0; i--) {
      const b = this.echoes[i];
      const dx = b.x - p.x, dy = b.y - p.y;
      if (dx * dx + dy * dy <= (b.r + CFG.player.r) * (b.r + CFG.player.r)) {
        return this.die('KILLED BY YOUR OWN ECHO');
      }
    }

    for (const e of this.enemies) {
      const dx = e.x - p.x, dy = e.y - p.y;
      if (dx * dx + dy * dy <= (e.r + CFG.player.r) * (e.r + CFG.player.r)) {
        return this.die('KILLED BY A ' + e.type.toUpperCase());
      }
    }
  }

  die(cause) {
    if (this.state !== STATE.PLAY) return;
    this.state = STATE.DEAD;
    this.deathCause = cause;
    this.player.alive = false;
    this.timeScale = 0.28;
    this.fx.burst(this.player.x, this.player.y, COL.player, 34, 380, 0.9);
    this.fx.ring(this.player.x, this.player.y, COL.player, 8, 260, 0.6, 5);
    this.fx.addShake(20);
    this.fx.addFlash(0.5, cause.indexOf('ECHO') >= 0 ? COL.echo : '#ffffff');
    audio.sfx.hurt();
    audio.stopMusic();

    const s = Math.floor(this.score);
    this.newBest = s > save.get('best');
    this.coinsEarned = Math.floor(s / 100);
    save.patch({
      best: Math.max(save.get('best'), s),
      bestTime: Math.max(save.get('bestTime'), this.elapsed),
      runs: save.get('runs') + 1,
      totalKills: save.get('totalKills') + this.kills,
      echoKillsTotal: save.get('echoKillsTotal') + this.echoKills,
      coins: save.get('coins') + this.coinsEarned,
    });
    this.missionResult = meta.applyRun({
      time: this.elapsed,
      kills: this.kills,
      echoKills: this.echoKills,
      score: s,
      debt: this.records.length,
    });
    this.onStateChange(this.state);
  }

  // ---------- interactive onboarding, no tutorial screens ----------

  showHint(text, dur) { this.hint = text; this.hintT = dur; }

  onboarding() {
    if (!save.get('seenDrag')) {
      if (this.player.moved > 220) { save.set('seenDrag', true); this.hint = null; this.hintT = 0; }
      else if (this.hintT <= 0) this.showHint('DRAG TO MOVE', 1.2);
      return;
    }
    if (!save.get('seenTap') && this.elapsed > 1.2 && this.hintT <= 0) this.showHint('TAP TO SHOOT', 1.2);
  }
}
