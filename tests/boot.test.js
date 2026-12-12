import test from 'node:test';
import assert from 'node:assert/strict';
import { bootGame } from '../src/boot.js';

function fakeDoc() {
  const loading = { classes: new Set(), innerHTML: '', classList: { add: (c) => loading.classes.add(c), remove: (c) => loading.classes.delete(c) } };
  loading.classes.add('initial');
  return { loading, querySelector: (s) => (s === '#loading' ? loading : null) };
}
const now = (fn) => fn();

test('a successful start hides the loading screen', () => {
  const doc = fakeDoc(); let started = 0;
  bootGame(() => { started += 1; }, { doc, schedule: now });
  assert.equal(started, 1);
  assert.ok(doc.loading.classes.has('done'));
});

test('the game only starts after the loading screen had a chance to show', () => {
  const doc = fakeDoc(); let started = 0; let queued = null;
  bootGame(() => { started += 1; }, { doc, schedule: (fn) => { queued = fn; } });
  assert.equal(started, 0, 'nothing heavy runs before the scheduled callback');
  queued();
  assert.equal(started, 1);
});

test('when 3D cannot start, a clear message replaces the loading screen instead of a blank page', () => {
  const doc = fakeDoc();
  const originalError = console.error; console.error = () => {};
  bootGame(() => { throw new Error('Error creating WebGL context.'); }, { doc, schedule: now });
  console.error = originalError;
  assert.ok(doc.loading.classes.has('error'));
  assert.ok(!doc.loading.classes.has('done'));
  assert.match(doc.loading.innerHTML, /Could not start the game/);
  assert.match(doc.loading.innerHTML, /WebGL/);
});

test('it still works on a page without a loading element', () => {
  let started = 0;
  bootGame(() => { started += 1; }, { doc: { querySelector: () => null }, schedule: now });
  assert.equal(started, 1);
});
