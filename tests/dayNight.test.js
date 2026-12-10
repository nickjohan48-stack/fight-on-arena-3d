import test from 'node:test';
import assert from 'node:assert/strict';
import { skyState, formatClock } from '../src/openworld/dayNight.js';

test('noon is bright with the sun overhead, midnight is dark with the moon up', () => {
  const noon = skyState(0.5); const midnight = skyState(0);
  assert.ok(noon.sunDir.y > 0.8 && noon.daylight > 0.95);
  assert.ok(midnight.sunDir.y < -0.8 && midnight.daylight < 0.05);
  assert.ok(noon.hemiIntensity > midnight.hemiIntensity * 2);
  assert.ok(midnight.moonIntensity > noon.moonIntensity);
  assert.ok(midnight.starAlpha > 0.9 && noon.starAlpha === 0);
  assert.equal(noon.isNight, false); assert.equal(midnight.isNight, true);
  assert.ok(noon.fogFar > midnight.fogFar, 'night is murkier');
});

test('sunrise and sunset are warm orange', () => {
  for (const t of [0.25, 0.75]) {
    const s = skyState(t);
    assert.ok(s.twilight > 0.9);
    assert.ok(s.skyColor[0] > s.skyColor[2], 'red beats blue at twilight');
  }
  assert.ok(skyState(0.5).skyColor[2] > skyState(0.5).skyColor[0], 'blue sky at noon');
});

test('the sun moves smoothly and the cycle wraps around', () => {
  let worst = 0; let prev = skyState(0);
  for (let t = 0.01; t <= 1.001; t += 0.01) {
    const s = skyState(t);
    worst = Math.max(worst, Math.abs(s.sunDir.y - prev.sunDir.y), Math.abs(s.hemiIntensity - prev.hemiIntensity) / 2);
    prev = s;
  }
  assert.ok(worst < 0.15, `largest jump ${worst.toFixed(3)}`);
  assert.ok(Math.abs(skyState(1.25).sunDir.x - skyState(0.25).sunDir.x) < 1e-9);
  assert.ok(Math.abs(skyState(-0.5).sunDir.y - skyState(0.5).sunDir.y) < 1e-9);
});

test('sun direction is a unit vector and colours are valid', () => {
  for (let t = 0; t < 1; t += 0.05) {
    const s = skyState(t);
    assert.ok(Math.abs(Math.hypot(s.sunDir.x, s.sunDir.y, s.sunDir.z) - 1) < 1e-9);
    [...s.skyColor, ...s.fogColor, ...s.sunColor].forEach((v) => assert.ok(v >= 0 && v <= 1.0001));
    assert.ok(s.sunIntensity >= 0 && s.hemiIntensity > 0);
  }
});

test('the clock reads like a clock', () => {
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(0.5), '12:00');
  assert.equal(formatClock(0.25), '06:00');
  assert.equal(formatClock(1.75), '18:00');
});
