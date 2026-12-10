import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseQuality, QUALITY_SETTINGS } from '../src/render/quality.js';

test('desktops get full quality, phones and tablets get the light profile', () => {
  assert.equal(chooseQuality({ coarse: false, width: 1920, cores: 8, memory: 8 }), 'high');
  assert.equal(chooseQuality({ coarse: true, width: 844, cores: 8, memory: 6 }), 'low');
  assert.equal(chooseQuality({ coarse: true, width: 1180 }), 'low');
});

test('weak hardware and tiny windows also drop to low', () => {
  assert.equal(chooseQuality({ cores: 2 }), 'low');
  assert.equal(chooseQuality({ memory: 2 }), 'low');
  assert.equal(chooseQuality({ width: 600 }), 'low');
});

test('the address override wins, and junk values are ignored', () => {
  assert.equal(chooseQuality({ override: 'high', coarse: true }), 'high');
  assert.equal(chooseQuality({ override: 'low', coarse: false }), 'low');
  assert.equal(chooseQuality({ override: 'ultra', coarse: true }), 'low');
});

test('the low profile really is lighter in every way that matters', () => {
  const { low, high } = QUALITY_SETTINGS;
  assert.equal(low.bloom, false); assert.equal(high.bloom, true);
  for (const k of ['maxPixelRatio', 'shadowMap', 'terrainSegments', 'trees', 'rocks', 'flowers', 'clouds', 'updateRadius']) {
    assert.ok(low[k] < high[k], `${k}: low ${low[k]} should be below high ${high[k]}`);
  }
});
