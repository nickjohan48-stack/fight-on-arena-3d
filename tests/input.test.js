import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal fake browser objects so the Input class can run under Node.
const listeners = {};
globalThis.window = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); } };
let pads = [];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });

const { Input, combineMoves, applyDeadzone } = await import('../src/input/input.js');
const { createTouchControls } = await import('../src/input/touch.js');

const down = (code) => listeners.keydown.forEach((f) => f({ code, repeat: false, preventDefault() {} }));
const up = (code) => listeners.keyup.forEach((f) => f({ code }));

test('movement vectors combine and are limited to length 1', () => {
  const m = combineMoves({ x: 1, z: 0 }, { x: 0, z: 1 });
  assert.ok(Math.abs(Math.hypot(m.x, m.z) - 1) < 1e-9);
  assert.deepEqual(combineMoves({ x: 0.3, z: 0 }, { x: 0, z: 0 }), { x: 0.3, z: 0 });
});

test('the stick deadzone ignores small drift and rescales the rest', () => {
  assert.deepEqual(applyDeadzone(0.1, 0.1), { x: 0, z: 0 });
  const full = applyDeadzone(1, 0);
  assert.ok(Math.abs(full.x - 1) < 1e-9);
});

test('WASD and arrow keys move; opposite keys cancel', () => {
  const input = new Input();
  down('KeyW'); down('KeyD');
  let s = input.sample();
  assert.ok(s.moveZ < 0 && s.moveX > 0);
  assert.ok(Math.abs(Math.hypot(s.moveX, s.moveZ) - 1) < 1e-9, 'diagonal is normalised');
  up('KeyW'); up('KeyD');
  down('ArrowLeft'); down('KeyD');
  s = input.sample();
  assert.equal(s.moveX, 0);
  up('ArrowLeft'); up('KeyD');
});

test('attack keys fire once per press, and special beats heavy beats light', () => {
  const input = new Input();
  down('KeyJ');
  assert.equal(input.sample().attack, 'light');
  assert.equal(input.sample().attack, null, 'a held key does not repeat');
  up('KeyJ');
  down('KeyJ'); down('KeyK'); down('KeyL');
  assert.equal(input.sample().attack, 'special');
  up('KeyJ'); up('KeyK'); up('KeyL');
  down('KeyX');
  assert.equal(input.sample().attack, 'heavy');
  up('KeyX');
});

test('block is held, dash and jump are one-shot', () => {
  const input = new Input();
  down('KeyQ');
  assert.equal(input.sample().block, true);
  assert.equal(input.sample().block, true);
  up('KeyQ');
  assert.equal(input.sample().block, false);
  down('ShiftLeft'); down('Space');
  const s = input.sample();
  assert.equal(s.dash, true); assert.equal(s.jump, true);
  assert.equal(input.sample().dash, false);
  up('ShiftLeft'); up('Space');
});

test('menu keys call their handlers', () => {
  const input = new Input();
  let called = 0;
  input.onKey('Enter', () => { called += 1; });
  down('Enter'); up('Enter');
  assert.equal(called, 1);
});

test('losing window focus releases stuck keys', () => {
  const input = new Input();
  down('KeyD');
  listeners.blur.forEach((f) => f());
  assert.equal(input.sample().moveX, 0);
});

test('a gamepad moves with the stick and fires buttons once', () => {
  const input = new Input();
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
  pads = [{ connected: true, axes: [1, 0], buttons }];
  let s = input.sample();
  assert.ok(s.moveX > 0.9);
  buttons[2].pressed = true; // X = punch
  assert.equal(input.sample().attack, 'light');
  assert.equal(input.sample().attack, null, 'held button does not repeat');
  buttons[2].pressed = false; buttons[4].pressed = true; // LB = block
  assert.equal(input.sample().block, true);
  buttons[4].pressed = false; buttons[0].pressed = true; // A = jump
  assert.equal(input.sample().jump, true);
  pads = [];
});

test('touch controls feed the same input: stick moves, buttons attack and hold block', () => {
  const input = new Input();
  const mk = (extra = {}) => {
    const el = { style: {}, dataset: {}, handlers: {}, classList: { add() {}, remove() {} },
      addEventListener(t, f) { el.handlers[t] = f; }, setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 132, height: 132 }), ...extra };
    return el;
  };
  const stick = mk(); const knob = mk();
  const buttons = [mk({ dataset: { act: 'light' } }), mk({ dataset: { act: 'block', hold: '1' } })];
  const root = { innerHTML: '', hidden: true,
    querySelector: (s) => (s === '#touch-stick' ? stick : knob),
    querySelectorAll: () => buttons };
  createTouchControls(root, input);
  assert.equal(root.hidden, false);

  stick.handlers.pointerdown({ pointerId: 1, clientX: 66 + 46, clientY: 66, preventDefault() {} });
  assert.ok(input.sample().moveX > 0.9);
  stick.handlers.pointerup({ pointerId: 1 });
  assert.equal(input.sample().moveX, 0);

  buttons[0].handlers.pointerdown({ pointerId: 2, preventDefault() {} });
  assert.equal(input.sample().attack, 'light');
  buttons[1].handlers.pointerdown({ pointerId: 3, preventDefault() {} });
  assert.equal(input.sample().block, true);
  buttons[1].handlers.pointerup({});
  assert.equal(input.sample().block, false);
});
