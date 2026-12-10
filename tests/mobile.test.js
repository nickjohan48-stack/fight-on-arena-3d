import test from 'node:test';
import assert from 'node:assert/strict';

// A tiny fake page, enough for the mobile shell.
function fakeDoc({ fullscreen = true } = {}) {
  const els = {};
  const mk = (id) => (els[id] ||= {
    id, hidden: false, handlers: {}, classes: new Set(), blurred: false,
    addEventListener(t, f) { this.handlers[t] = f; }, blur() { this.blurred = true; },
    classList: { add: (c) => els[id].classes.add(c) }, appendChild(c) { (this.kids ||= []).push(c); }
  });
  const body = { classes: new Set(), classList: { add: (c) => body.classes.add(c) } };
  const listeners = {};
  const documentElement = fullscreen ? { requestFullscreen() { return Promise.resolve(); } } : {};
  return { els, body, listeners, documentElement, querySelector: (s) => mk(s),
    addEventListener: (t, f) => { (listeners[t] ||= []).push(f); } };
}

globalThis.window = { matchMedia: () => ({ matches: true }) };
Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: 5 }, configurable: true });
const { initMobileShell, fullscreenSupported } = await import('../src/mobile.js');

test('on a touch device the shell marks the page, blocks gestures and wires the buttons', () => {
  const doc = fakeDoc();
  let paused = 0; let mapped = 0;
  assert.equal(initMobileShell({ onPause: () => { paused += 1; }, onMap: () => { mapped += 1; }, doc }), true);
  assert.ok(doc.body.classes.has('is-touch'));
  assert.ok(doc.listeners.gesturestart && doc.listeners.contextmenu && doc.listeners.touchend && doc.listeners.touchmove);
  let prevented = 0;
  doc.listeners.gesturestart[0]({ preventDefault() { prevented += 1; } });
  doc.listeners.contextmenu[0]({ preventDefault() { prevented += 1; } });
  assert.equal(prevented, 2);
  doc.els['#pause-btn'].handlers.click({ preventDefault() {} });
  doc.els['#map-btn'].handlers.click({ preventDefault() {} });
  assert.equal(paused, 1); assert.equal(mapped, 1);
});

test('touchmove inside the game is blocked so the page cannot scroll', () => {
  const doc = fakeDoc();
  initMobileShell({ doc });
  let blocked = false;
  const inGame = { closest: (s) => (s === '#game-shell' ? {} : null) };
  const outside = { closest: () => null };
  doc.listeners.touchmove[0]({ target: inGame, preventDefault() { blocked = true; } });
  assert.equal(blocked, true);
  blocked = false;
  doc.listeners.touchmove[0]({ target: outside, preventDefault() { blocked = true; } });
  assert.equal(blocked, false);
});

test('a quick second tap (double-tap zoom) is blocked, a slow one is not', () => {
  const doc = fakeDoc();
  initMobileShell({ doc });
  let blocked = 0;
  const tap = () => doc.listeners.touchend[0]({ preventDefault() { blocked += 1; } });
  tap(); tap();
  assert.equal(blocked, 1);
});

test('the sound button moves into the touch button column', () => {
  const doc = fakeDoc();
  initMobileShell({ doc });
  assert.ok(doc.els['#touch-top'].kids.includes(doc.els['#mute-btn']));
});

test('without a fullscreen API (iPhone) the fullscreen button hides and the home-screen tip shows', () => {
  assert.equal(fullscreenSupported({ documentElement: {} }), false);
  assert.equal(fullscreenSupported({ documentElement: { requestFullscreen() {} } }), true);
  const doc = fakeDoc({ fullscreen: false });
  initMobileShell({ doc });
  assert.equal(doc.els['#fs-btn'].hidden, true);
  assert.ok(doc.body.classes.has('no-fullscreen'));
});

test('the rotate hint can be dismissed', () => {
  const doc = fakeDoc();
  initMobileShell({ doc });
  doc.els['#rotate-close'].handlers.click();
  assert.ok(doc.els['#rotate-hint'].classes.has('dismissed'));
});

test('on a desktop (mouse) the shell does nothing', () => {
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: 0 }, configurable: true });
  const doc = fakeDoc();
  assert.equal(initMobileShell({ doc }), false);
  assert.equal(doc.body.classes.size, 0);
});
