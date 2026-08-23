import { CFG, clamp } from './config.js';
import { Input } from './input.js';
import { Game, STATE } from './game.js';
import { UI } from './ui.js';
import { render } from './render.js';
import * as audio from './audio.js';

const app = document.getElementById('app');
const canvas = document.getElementById('game');
const g = canvas.getContext('2d', { alpha: false, desynchronized: true });

const view = { w: CFG.W, h: 960, scale: 1, ox: 0, oy: 0, cssScale: 1, safeTop: 0 };

// Read the notch / Dynamic Island insets from CSS so the HUD never hides under them.
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
document.body.appendChild(probe);

function resize() {
  const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
  // Fall back to viewport size if the container has not been laid out yet
  // (hidden tab, splash still up, WKWebView first paint).
  const cw = app.clientWidth || window.innerWidth || CFG.W;
  const ch = app.clientHeight || window.innerHeight || 960;

  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  canvas.style.width = cw + 'px';
  canvas.style.height = ch + 'px';

  const cssScale = cw / CFG.W;
  view.cssScale = cssScale;
  view.w = CFG.W;
  view.h = clamp(ch / cssScale, CFG.minH, CFG.maxH);
  view.scale = cssScale * dpr;
  view.ox = 0;
  view.oy = Math.round((ch - view.h * cssScale) / 2 * dpr);

  const cs = getComputedStyle(probe);
  const safeTopPx = parseFloat(cs.paddingTop) || 0;
  const safeBotPx = parseFloat(cs.paddingBottom) || 0;
  view.safeTop = safeTopPx / cssScale;
  CFG.padTop = Math.max(100, view.safeTop + 88);
  CFG.padBottom = Math.max(30, safeBotPx / cssScale + 18);
}

const input = new Input(canvas);
const game = new Game(view, input);
const ui = new UI(document.getElementById('ui'), game);

resize();
game.reset();

window.addEventListener('resize', resize);
// Self-heals if the container is laid out after boot (0x0 at first paint).
if (window.ResizeObserver) new ResizeObserver(resize).observe(app);
window.addEventListener('orientationchange', () => setTimeout(resize, 150));
window.visualViewport?.addEventListener('resize', resize);

// First user gesture anywhere unlocks WebAudio (iOS requirement).
const unlockOnce = () => { audio.unlock(); window.removeEventListener('pointerdown', unlockOnce); };
window.addEventListener('pointerdown', unlockOnce);

let last = performance.now();
let paused = false;

document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  if (paused) {
    audio.stopMusic();
  } else {
    last = performance.now();
    if (game.state === STATE.PLAY) audio.startMusic();
  }
});

function frame(now) {
  requestAnimationFrame(frame);
  if (paused) return;

  // Clamp dt so a background stall or slow frame cannot tunnel collisions.
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;

  game.update(dt);
  render(g, game, view, dt);
}

requestAnimationFrame(frame);

// Expose for debugging / automated smoke tests.
window.__bf = { game, view, input, CFG };
