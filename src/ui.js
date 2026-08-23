import { STATE } from './game.js';
import * as save from './save.js';
import * as audio from './audio.js';
import * as meta from './meta.js';

const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };
const fmt = (n) => Math.floor(n).toLocaleString();
const fmtT = (s) => { const m = Math.floor(s / 60); const r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };

export class UI {
  constructor(root, game) {
    this.root = root;
    this.game = game;
    this.panel = null;
    game.onStateChange = (s) => { this.panel = null; this.render(s); };
    this.render(game.state);
  }

  render(state) {
    this.root.innerHTML = '';
    this.root.classList.toggle('on', state !== STATE.PLAY);
    if (state === STATE.PLAY) return;
    let node;
    if (this.panel === 'ships') node = this.ships();
    else if (this.panel === 'daily') node = this.daily();
    else node = state === STATE.MENU ? this.menu() : this.dead();
    this.wire(node);
    this.root.appendChild(node);
  }

  go(panel) { this.panel = panel; this.render(this.game.state); }

  bar(prog, goal) {
    const pct = Math.min(100, Math.round((prog / goal) * 100));
    return '<div class="bar"><i style="width:' + pct + '%"></i></div>';
  }

  menu() {
    const streak = save.get('streak') || 0;
    const m = meta.dailyMissions();
    const open = m.list.filter((t) => !t.done).length;
    return el(`
      <div class="screen fade">
        <div class="logo">BACKFIRE</div>
        <div class="tag">Every bullet you fire<br><b>comes back at you</b><br>forever</div>
        <button class="btn" data-a="play">Play</button>
        <div class="chips">
          <div class="chip"><span>Best</span><b>${fmt(save.get('best'))}</b></div>
          <div class="chip"><span>Streak</span><b>${streak}d</b></div>
          <div class="chip"><span>Coins</span><b>${fmt(save.get('coins'))}</b></div>
        </div>
        <div class="row">
          <button class="btn ghost" data-a="ships">Ships</button>
          <button class="btn ghost" data-a="daily">Daily${open ? ' &bull; ' + open : ''}</button>
          <button class="btn ghost" data-a="mute">${audio.isMuted() ? 'Sound Off' : 'Sound On'}</button>
        </div>
      </div>`);
  }

  ships() {
    const owned = meta.ownedShips();
    const cur = save.get('ship');
    const coins = save.get('coins');
    const rows = meta.SHIPS.map((s) => {
      const has = owned.indexOf(s.id) >= 0;
      const sel = cur === s.id;
      const btn = has
        ? (sel ? '<span class="pill on">Equipped</span>'
               : `<button class="btn ghost sm" data-a="pick" data-id="${s.id}">Equip</button>`)
        : `<button class="btn ghost sm" data-a="buy" data-id="${s.id}" ${coins >= s.cost ? '' : 'disabled'}>${fmt(s.cost)} &#9679;</button>`;
      return `<div class="item ${sel ? 'sel' : ''}">
          <div class="item-l"><div class="item-n">${s.name}</div><div class="item-d">${s.line}</div></div>
          <div>${btn}</div>
        </div>`;
    }).join('');
    return el(`
      <div class="screen fade">
        <div class="h2">Ships</div>
        <div class="tag" style="font-size:10px">Every ship is a trade-off, never an upgrade</div>
        <div class="list">${rows}</div>
        <div class="chips"><div class="chip"><span>Coins</span><b>${fmt(coins)}</b></div></div>
        <button class="btn" data-a="back">Back</button>
      </div>`);
  }

  daily() {
    const m = meta.dailyMissions();
    const rows = m.list.map((t) => `
      <div class="item ${t.done ? 'done' : ''}">
        <div class="item-l">
          <div class="item-n">${t.text}</div>
          ${this.bar(t.prog, t.goal)}
          <div class="item-d">${t.done ? 'Complete' : Math.floor(t.prog) + ' / ' + t.goal}</div>
        </div>
        <div class="pill ${t.done ? 'on' : ''}">${t.reward} &#9679;</div>
      </div>`).join('');
    return el(`
      <div class="screen fade">
        <div class="h2">Daily</div>
        <div class="tag" style="font-size:10px">Resets at midnight &bull; streak ${save.get('streak') || 0} day${(save.get('streak') || 0) === 1 ? '' : 's'}</div>
        <div class="list">${rows}</div>
        <button class="btn" data-a="back">Back</button>
      </div>`);
  }

  dead() {
    const g = this.game;
    const score = Math.floor(g.score);
    const mr = g.missionResult || { coins: 0, completed: [] };
    const done = mr.completed.map((t) => `<div class="mission-hit">&#10003; ${t.text} &nbsp;+${t.reward} &#9679;</div>`).join('');
    return el(`
      <div class="screen fade">
        <div class="dead-t">Run Over</div>
        <div class="cause">${g.deathCause}</div>
        <div class="big">${fmt(score)}</div>
        ${g.newBest ? '<div class="new">New Best</div>' : `<div class="tag">BEST ${fmt(save.get('best'))}</div>`}
        <div class="stats">
          <div class="stat"><div class="k">Survived</div><div class="v">${fmtT(g.elapsed)}</div></div>
          <div class="stat"><div class="k">Kills</div><div class="v">${g.kills}</div></div>
          <div class="stat"><div class="k">Echo Kills</div><div class="v">${g.echoKills}</div></div>
          <div class="stat"><div class="k">Coins</div><div class="v">+${fmt(g.coinsEarned || 0)}</div></div>
        </div>
        ${done}
        ${g.secondWindUsed ? '' : '<button class="btn ad" data-a="revive">Second Wind &#9654; Ad</button>'}
        <button class="btn" data-a="play">Retry</button>
        <div class="row">
          <button class="btn ghost" data-a="menu">Menu</button>
          <button class="btn ghost" data-a="share">Share</button>
        </div>
        ${g.secondWindUsed ? '' : '<div class="tag" style="font-size:9px;opacity:.5">AD PLACEHOLDER &bull; REVIVE IS FREE IN THIS BUILD</div>'}
      </div>`);
  }

  wire(scope) {
    scope.querySelectorAll('[data-a]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.unlock();
        audio.sfx.ui();
        const a = b.dataset.a;
        if (a === 'play') { this.panel = null; this.game.start(); }
        else if (a === 'menu') { this.panel = null; this.game.toMenu(); }
        else if (a === 'revive') this.game.secondWind();
        else if (a === 'ships') this.go('ships');
        else if (a === 'daily') this.go('daily');
        else if (a === 'back') this.go(null);
        else if (a === 'pick') { meta.selectShip(b.dataset.id); this.render(this.game.state); }
        else if (a === 'buy') {
          if (meta.buyShip(b.dataset.id).ok) audio.sfx.reward();
          this.render(this.game.state);
        }
        else if (a === 'mute') { audio.setMuted(!audio.isMuted()); this.render(this.game.state); }
        else if (a === 'share') this.share();
      });
    });
  }

  async share() {
    const g = this.game;
    const text = `I lasted ${fmtT(g.elapsed)} in BACKFIRE for ${fmt(g.score)} points. ${g.echoKills} of my kills came from my own returning bullets.`;
    try {
      if (navigator.share) await navigator.share({ title: 'BACKFIRE', text });
      else { await navigator.clipboard.writeText(text); alert('Copied to clipboard'); }
    } catch (e) { /* user dismissed the share sheet */ }
  }
}
