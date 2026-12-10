import test from 'node:test';
import assert from 'node:assert/strict';

const listeners = {};
globalThis.window = { addEventListener: (t, f) => { (listeners[t] ||= []).push(f); } };
let pads = [];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const { WorldInput } = await import('../src/openworld/worldInput.js');
const down = (code) => listeners.keydown.forEach((f) => f({ code, repeat: false, preventDefault() {} }));
const up = (code) => listeners.keyup.forEach((f) => f({ code }));

function fakeCanvas() {
  const h = {};
  return { h, addEventListener(t, f) { h[t] = f; }, requestPointerLock() { this.asked = true; } };
}

test('WASD moves, Shift sprints, arrows look around', () => {
  const input = new WorldInput();
  down('KeyW'); down('ShiftLeft'); down('ArrowRight');
  const { intent } = input.sample(1 / 60);
  assert.ok(intent.moveZ < 0); assert.equal(intent.sprint, true);
  assert.ok(input.consumeLook().x > 0);
  assert.deepEqual(input.consumeLook(), { x: 0, y: 0 }, 'look is consumed once');
  up('KeyW'); up('ShiftLeft'); up('ArrowRight');
  assert.equal(input.sample().intent.sprint, false);
});

test('attack keys fire once; special beats heavy beats light', () => {
  const input = new WorldInput();
  down('KeyJ');
  assert.equal(input.sample().intent.attack, 'light');
  assert.equal(input.sample().intent.attack, null);
  up('KeyJ');
  down('KeyJ'); down('KeyK'); down('KeyC');
  assert.equal(input.sample().intent.attack, 'special');
  up('KeyJ'); up('KeyK'); up('KeyC');
});

test('lock-on, interact and map are one-shot world actions', () => {
  const input = new WorldInput();
  down('Tab'); down('KeyF'); down('KeyM');
  let { actions } = input.sample();
  assert.deepEqual(actions, { lock: true, interact: true, map: true });
  ({ actions } = input.sample());
  assert.deepEqual(actions, { lock: false, interact: false, map: false });
  up('Tab'); up('KeyF'); up('KeyM');
});

test('dodge and jump are one-shot; block is held', () => {
  const input = new WorldInput();
  down('KeyE'); down('Space'); down('KeyQ');
  let { intent } = input.sample();
  assert.ok(intent.dash && intent.jump && intent.block);
  ({ intent } = input.sample());
  assert.ok(!intent.dash && !intent.jump && intent.block);
  up('KeyQ');
  assert.equal(input.sample().intent.block, false);
});

test('the mouse: click captures the pointer and punches; right button blocks; movement looks when captured', () => {
  const canvas = fakeCanvas();
  const input = new WorldInput(canvas);
  canvas.h.mousedown({ button: 0, preventDefault() {} });
  assert.equal(canvas.asked, true);
  assert.equal(input.sample().intent.attack, 'light');
  canvas.h.mousedown({ button: 2, preventDefault() {} });
  assert.equal(input.sample().intent.block, true);
  listeners.mouseup.forEach((f) => f({ button: 2 }));
  assert.equal(input.sample().intent.block, false);
  listeners.mousemove.forEach((f) => f({ movementX: 12, movementY: 3 }));
  assert.deepEqual(input.consumeLook(), { x: 0, y: 0 }, 'ignored while the pointer is not captured');
  input.locked = true;
  listeners.mousemove.forEach((f) => f({ movementX: 12, movementY: 3 }));
  assert.deepEqual(input.consumeLook(), { x: 12, y: 3 });
  canvas.h.mousedown({ button: 1, preventDefault() {} });
  assert.equal(input.sample().actions.lock, true);
});

test('a gamepad moves, looks with the right stick, sprints and locks on', () => {
  const input = new WorldInput();
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
  pads = [{ connected: true, axes: [0.8, 0, 0.9, 0], buttons }];
  let s = input.sample(1 / 60);
  assert.ok(s.intent.moveX > 0.5);
  assert.ok(input.consumeLook().x > 0);
  buttons[10].pressed = true; buttons[11].pressed = true; buttons[2].pressed = true;
  s = input.sample(1 / 60);
  assert.equal(s.intent.sprint, true); assert.equal(s.actions.lock, true); assert.equal(s.intent.attack, 'light');
  s = input.sample(1 / 60);
  assert.equal(s.actions.lock, false); assert.equal(s.intent.attack, null);
  pads = [];
});

test('touch input works through the same calls the on-screen controls use', () => {
  const input = new WorldInput();
  input.setTouchStick(1, 0);
  assert.ok(input.sample().intent.moveX > 0.9);
  input.setTouchStick(0, 0);
  input.touchPress('heavy');
  assert.equal(input.sample().intent.attack, 'heavy');
  input.touchHold('sprint', true);
  assert.equal(input.sample().intent.sprint, true);
  input.touchHold('sprint', false);
  input.addLook(30, -10);
  assert.deepEqual(input.consumeLook(), { x: 30, y: -10 });
});

test('on touch devices, mouse events emulated from taps are ignored (no accidental punches)', () => {
  const canvas = fakeCanvas();
  const input = new WorldInput(canvas);
  input.touchMode = true;
  canvas.h.mousedown({ button: 0, preventDefault() {} });
  assert.equal(canvas.asked, undefined, 'must not try to capture the pointer');
  assert.equal(input.sample().intent.attack, null);
  input.locked = true;
  listeners.mousemove.forEach((f) => f({ movementX: 40, movementY: 40 }));
  assert.deepEqual(input.consumeLook(), { x: 0, y: 0 });
});
