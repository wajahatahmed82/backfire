// One-thumb input: relative drag to move, quick tap to fire.
// A tap is a pointer down/up under TAP_MS with under TAP_PX of travel.
const TAP_MS = 230;
const TAP_PX = 14;

export class Input {
  constructor(el) {
    this.el = el;
    this.active = false;
    this.dx = 0;          // consumed drag delta this frame, in screen px
    this.dy = 0;
    this.tapped = false;  // consumed once per frame
    this.travel = 0;
    this.downT = 0;
    this.lx = 0; this.ly = 0;
    this.pid = null;
    this.totalDrag = 0;   // lifetime, used by onboarding
    this._bind();
  }

  _bind() {
    const opt = { passive: false };
    this.el.addEventListener('pointerdown', (e) => this._down(e), opt);
    this.el.addEventListener('pointermove', (e) => this._move(e), opt);
    this.el.addEventListener('pointerup', (e) => this._up(e), opt);
    this.el.addEventListener('pointercancel', (e) => this._up(e), opt);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());

    // Desktop fallback so the game is testable without a touchscreen.
    this.keys = new Set();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') { e.preventDefault(); this.tapped = true; }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  _down(e) {
    if (this.pid !== null) return;
    this.pid = e.pointerId;
    this.el.setPointerCapture?.(e.pointerId);
    this.active = true;
    this.travel = 0;
    this.downT = performance.now();
    this.lx = e.clientX; this.ly = e.clientY;
    e.preventDefault();
  }

  _move(e) {
    if (e.pointerId !== this.pid) return;
    const dx = e.clientX - this.lx;
    const dy = e.clientY - this.ly;
    this.lx = e.clientX; this.ly = e.clientY;
    this.dx += dx; this.dy += dy;
    const d = Math.hypot(dx, dy);
    this.travel += d;
    this.totalDrag += d;
    e.preventDefault();
  }

  _up(e) {
    if (e.pointerId !== this.pid) return;
    const dt = performance.now() - this.downT;
    if (dt <= TAP_MS && this.travel <= TAP_PX) this.tapped = true;
    this.pid = null;
    this.active = false;
    e.preventDefault();
  }

  // Called once per frame by the game; returns and clears accumulated input.
  consume() {
    const r = { dx: this.dx, dy: this.dy, tap: this.tapped, held: this.active };
    this.dx = 0; this.dy = 0; this.tapped = false;
    // Keyboard movement for desktop testing.
    const k = this.keys;
    const kx = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0);
    const ky = (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0);
    if (kx || ky) { r.dx += kx * 6; r.dy += ky * 6; r.held = true; }
    return r;
  }

  reset() { this.dx = 0; this.dy = 0; this.tapped = false; this.pid = null; this.active = false; }
}
