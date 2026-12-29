// Keyboard + mouse, translated to named actions. Gameplay reads `state`, never raw events.
import { FIELD, SHEET, THROW } from './config.js';

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: SHEET.houseX, y: SHEET.centreY, down: false };
    this.pressed = new Set(); // edge-triggered, cleared each frame by main
    const toLogical = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) / rect.width * FIELD.width,
        y: (e.clientY - rect.top) / rect.height * FIELD.height,
      };
    };
    canvas.addEventListener('mousemove', (e) => Object.assign(this.mouse, toLogical(e)));
    canvas.addEventListener('mousedown', (e) => {
      Object.assign(this.mouse, toLogical(e));
      this.mouse.down = true;
      this.pressed.add('deliver');
    });
    addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.pressed.add(e.deltaY < 0 ? 'power+' : 'power-');
    }, { passive: false });
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'enter' || k === ' ') this.pressed.add('deliver');
        if (k === 'q') this.pressed.add('spin-');
        if (k === 'e') this.pressed.add('spin+');
        if (k === 'r') this.pressed.add('restart');
        if (k === 'p') this.pressed.add('pause');
        if (k === 'm') this.pressed.add('mute');
        if (['1', '2', '3'].includes(k)) this.pressed.add('difficulty' + k);
      }
      this.keys.add(k);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  /** Aim angle implied by the mouse position, clamped to the legal window. */
  mouseAim() {
    const aim = Math.atan2(this.mouse.y - SHEET.centreY, Math.max(60, this.mouse.x - SHEET.hackX));
    return Math.max(-THROW.maxAim, Math.min(THROW.maxAim, aim));
  }

  /** Held-key aim adjustments for this frame: [dAim, dPower]. */
  heldAdjust(dt) {
    let dAim = 0, dPower = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) dAim -= 0.09 * dt;
    if (this.keys.has('arrowright') || this.keys.has('d')) dAim += 0.09 * dt;
    if (this.keys.has('arrowup') || this.keys.has('w')) dPower += 150 * dt;
    if (this.keys.has('arrowdown') || this.keys.has('s')) dPower -= 150 * dt;
    return [dAim, dPower];
  }

  get sweeping() { return this.keys.has(' ') || this.mouse.down; }
  take(action) { const had = this.pressed.has(action); this.pressed.delete(action); return had; }
  clearPressed() { this.pressed.clear(); }
}
