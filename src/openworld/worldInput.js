import { combineMoves, applyDeadzone } from '../input/input.js';

// Open-world controls: keyboard + mouse (pointer lock), gamepad and touch.
//   WASD move, Shift sprint, Space jump, arrows look
//   Left mouse / J / Z punch, K / X kick, L / C special
//   Right mouse / Q / V block (hold), E dodge, Tab / T / middle mouse lock-on
//   F interact (rest at shrines), M map, P / Esc pause, N sound
// sample() returns the same kind of intent the fighters already understand,
// plus a few world-only actions (look, lock-on, interact, map).

const KEY_ACTIONS = {
  light: ['KeyJ', 'KeyZ'], heavy: ['KeyK', 'KeyX'], special: ['KeyL', 'KeyC'],
  jump: ['Space'], dash: ['KeyE'], lock: ['Tab', 'KeyT'], interact: ['KeyF'], map: ['KeyM']
};
const HOLD_BLOCK = ['KeyQ', 'KeyV'];
const HOLD_SPRINT = ['ShiftLeft', 'ShiftRight'];
const PREVENT = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export class WorldInput {
  constructor(canvasTarget = null) {
    this.keys = new Set();
    this.edges = new Set();
    this.mouseHeld = new Set();
    this.lookX = 0; this.lookY = 0;
    this.touchStick = { x: 0, z: 0 };
    this.touchHeld = new Set();
    this.padPrev = {};
    this.keyHandlers = {};
    this.canvas = canvasTarget;
    this.locked = false;
    this.enabled = true;
    this.touchMode = false; // set on phones/tablets: ignore the mouse events browsers emulate from taps

    window.addEventListener('keydown', (e) => {
      if (PREVENT.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      for (const [action, codes] of Object.entries(KEY_ACTIONS)) if (codes.includes(e.code)) this.edges.add(action);
      const h = this.keyHandlers[e.code];
      if (h) h(e);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseHeld.clear(); this.touchHeld.clear(); this.touchStick = { x: 0, z: 0 }; });

    if (canvasTarget) {
      canvasTarget.addEventListener('mousedown', (e) => {
        if (!this.enabled || this.touchMode) return;
        if (!this.locked && canvasTarget.requestPointerLock) canvasTarget.requestPointerLock();
        this.mouseHeld.add(e.button);
        if (e.button === 0) this.edges.add('light');
        if (e.button === 1) { this.edges.add('lock'); e.preventDefault(); }
      });
      window.addEventListener('mouseup', (e) => this.mouseHeld.delete(e.button));
      canvasTarget.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('mousemove', (e) => {
        if (!this.locked || this.touchMode) return;
        this.addLook(e.movementX || 0, e.movementY || 0);
      });
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvasTarget; });
      }
    }
  }

  onKey(code, handler) { this.keyHandlers[code] = handler; }
  addLook(dx, dy) { this.lookX += dx; this.lookY += dy; }
  setTouchStick(x, z) { this.touchStick = { x, z }; }
  touchPress(action) { this.edges.add(action); }
  touchHold(action, down) { if (down) this.touchHeld.add(action); else this.touchHeld.delete(action); }
  releasePointer() { if (typeof document !== 'undefined' && document.exitPointerLock && this.locked) document.exitPointerLock(); }
  clearEdges() { this.edges.clear(); }

  _pad() {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && Array.from(pads).find((p) => p && p.connected);
    if (!pad) return null;
    const b = (i) => Boolean(pad.buttons[i] && pad.buttons[i].pressed);
    const now = {
      light: b(2), heavy: b(3), special: b(1), jump: b(0), dash: b(5) || b(7),
      block: b(4) || b(6), sprint: b(10), lock: b(11), interact: b(12), map: b(8)
    };
    const pressed = {};
    for (const k of Object.keys(now)) pressed[k] = now[k] && !this.padPrev[k];
    this.padPrev = now;
    return {
      move: applyDeadzone(pad.axes[0] || 0, pad.axes[1] || 0),
      look: applyDeadzone(pad.axes[2] || 0, pad.axes[3] || 0, 0.18),
      now, pressed
    };
  }

  // Returns this frame's player intent in screen space (moveX right, moveZ down).
  // Camera-relative conversion happens in the game, which knows the camera angle.
  sample(dt = 1 / 60) {
    const k = this.keys;
    const kb = {
      x: (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0),
      z: (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0)
    };
    const pad = this._pad();
    const move = combineMoves(kb, this.touchStick, pad ? pad.move : { x: 0, z: 0 });

    // Arrow keys and the right stick turn the camera.
    const arrows = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    const tilt = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
    this.lookX += arrows * 520 * dt; this.lookY += tilt * 380 * dt;
    if (pad) { this.lookX += pad.look.x * 620 * dt; this.lookY += pad.look.z * 420 * dt; }

    const has = (name) => this.edges.has(name) || (pad && pad.pressed[name]);
    let attack = null;
    if (has('special')) attack = 'special'; else if (has('heavy')) attack = 'heavy'; else if (has('light')) attack = 'light';

    const intent = {
      moveX: move.x, moveZ: move.z, attack,
      block: HOLD_BLOCK.some((c) => k.has(c)) || this.mouseHeld.has(2) || this.touchHeld.has('block') || Boolean(pad && pad.now.block),
      sprint: HOLD_SPRINT.some((c) => k.has(c)) || this.touchHeld.has('sprint') || Boolean(pad && pad.now.sprint),
      dash: Boolean(has('dash')), jump: Boolean(has('jump'))
    };
    const actions = { lock: Boolean(has('lock')), interact: Boolean(has('interact')), map: Boolean(has('map')) };
    this.edges.clear();
    return { intent, actions };
  }

  // Accumulated camera movement since the last call.
  consumeLook() {
    const l = { x: this.lookX, y: this.lookY };
    this.lookX = 0; this.lookY = 0;
    return l;
  }
}
