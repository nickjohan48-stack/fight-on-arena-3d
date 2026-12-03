import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTACKS, canStartAttack, calculateDamage, advanceCombo } from '../src/combat.js';

test('special attack is unavailable until the fighter has enough energy', () => {
  assert.equal(canStartAttack('special', 49), false);
  assert.equal(canStartAttack('special', 50), true);
});

test('light, heavy and special attacks have increasing base damage', () => {
  assert.ok(ATTACKS.light.damage < ATTACKS.heavy.damage);
  assert.ok(ATTACKS.heavy.damage < ATTACKS.special.damage);
});

test('guard reduces damage without making a hit completely harmless', () => {
  const damage = calculateDamage('heavy', { blocked: true, guardEfficiency: 0.78 });
  assert.ok(damage > 0);
  assert.ok(damage < ATTACKS.heavy.damage);
});

test('a connected hit extends a combo, an expired combo restarts at one', () => {
  assert.equal(advanceCombo(2, 0.8, 0.4), 3);
  assert.equal(advanceCombo(4, 0.1, 0.4), 1);
});
