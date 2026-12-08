// Collects keyboard, gamepad and touch input and turns it into one "intent":
// { moveX, moveZ, block, dash, jump, attack }. One-shot actions (attack, dash,
// jump) are reported once per press, so holding a key does not repeat them.

const DEADZONE = 0.22;

// Adds several movement vectors together and limits the result to length 1.
export function combineMoves(...vectors) {
  let x = 0; let z = 0;
  for (const v of vectors) { x += v.x; z += v.z; }
  const len = Math.hypot(x, z);
  if (len > 1) { x /= len; z /= len; }
  return { x, z };
}

export function applyDeadzone(x, y, dead = DEADZONE) {
  const len = Math.hypot(x, y);
  if (len < dead) return { x: 0, z: 0 };
  const scaled = (len - dead) / (1 - dead);
  return { x: (x / len) * scaled, z: (y / len) * scaled };
}

const KEY_MAP = {
  light: ['KeyJ', 'KeyZ'],
  heavy: ['KeyK', 'KeyX'],
  special: ['KeyL', 'KeyC'],
  jump: ['Space'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyE'],
  block: ['KeyQ', 'KeyV']
};
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export class Input {
  constructor() {
    this.keys = new Set();
    this.edges = new Set();
    this.touchStick = { x: 0, z: 0 };
    this.touchHeld = new Set();
    this.padPrev = {};
    this.onceHandlers = {}; // menu-style actions: pause, mute, confirm
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      if (PREVENT.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      this._edgeFromKey(e.code);
      const menu = this.onceHandlers[e.code];
      if (menu) menu(e);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.touchHeld.clear(); this.touchStick = { x: 0, z: 0 }; });
  }

  // Register a function to run when a key is pressed (pause, mute, menu confirm...).
  onKey(code, handler) { this.onceHandlers[code] = handler; }

  _edgeFromKey(code) {
    for (const action of ['light', 'heavy', 'special', 'jump', 'dash']) {
      if (KEY_MAP[action].includes(code)) this.edges.add(action);
    }
  }

  // Touch controls call these.
  setTouchStick(x, z) { this.touchStick = { x, z }; }
  touchPress(action) { this.edges.add(action); }
  touchHold(action, down) { if (down) this.touchHeld.add(action); else this.touchHeld.delete(action); }

  _keyboardMove() {
    const k = this.keys;
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const z = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    return { x, z };
  }

  _pad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && Array.from(pads).find((p) => p && p.connected);
    if (!pad) return null;
    const b = (i) => Boolean(pad.buttons[i] && pad.buttons[i].pressed);
    const move = applyDeadzone(pad.axes[0] || 0, pad.axes[1] || 0);
    if (b(14)) move.x = -1; if (b(15)) move.x = 1; if (b(12)) move.z = -1; if (b(13)) move.z = 1;
    const now = {
      light: b(2), heavy: b(3), special: b(1), jump: b(0), dash: b(5) || b(7),
      block: b(4) || b(6), start: b(9)
    };
    const pressed = {};
    for (const key of Object.keys(now)) pressed[key] = now[key] && !this.padPrev[key];
    this.padPrev = now;
    return { move, now, pressed };
  }

  // Returns this frame's intent for the player.
  sample() {
    const pad = this._pad();
    const move = combineMoves(this._keyboardMove(), this.touchStick, pad ? pad.move : { x: 0, z: 0 });

    let attack = null;
    const pick = (name) => this.edges.has(name) || (pad && pad.pressed[name]);
    if (pick('special')) attack = 'special';
    else if (pick('heavy')) attack = 'heavy';
    else if (pick('light')) attack = 'light';

    const block = KEY_MAP.block.some((c) => this.keys.has(c)) || this.touchHeld.has('block') || Boolean(pad && pad.now.block);
    const intent = {
      moveX: move.x, moveZ: move.z, block, attack,
      dash: this.edges.has('dash') || Boolean(pad && pad.pressed.dash),
      jump: this.edges.has('jump') || Boolean(pad && pad.pressed.jump)
    };
    this.edges.clear();
    return intent;
  }

  clearEdges() { this.edges.clear(); }
}
