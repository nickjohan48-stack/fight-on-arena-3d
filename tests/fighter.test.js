import test from 'node:test';
import assert from 'node:assert/strict';
import { Fighter, separate, NO_INTENT } from '../src/game/fighter.js';
import { resolveAttack } from '../src/game/resolve.js';
import { ATTACKS } from '../src/combat.js';
import { ARENA_RADIUS } from '../src/game/config.js';

function duel(distance = 1.6) {
  const a = new Fighter({ id: 'player', name: 'A' });
  const b = new Fighter({ id: 'enemy', name: 'B' });
  a.reset(-distance / 2, 0, Math.PI / 2);
  b.reset(distance / 2, 0, -Math.PI / 2);
  return { a, b };
}

// Runs a fighter forward in time, resolving any active attack frames.
function step(a, b, seconds, intentA = NO_INTENT, intentB = NO_INTENT, dt = 1 / 60) {
  const all = [];
  for (let t = 0; t < seconds; t += dt) {
    const events = [];
    a.update(dt, intentA, b, events);
    b.update(dt, intentB, a, events);
    for (let i = 0; i < events.length; i += 1) {
      const e = events[i];
      if (e.type === 'attackActive') resolveAttack(e.fighter, e.fighter === a ? b : a, events);
    }
    all.push(...events);
    intentA = NO_INTENT; intentB = NO_INTENT; // attack/dash/jump are one-shot edges
  }
  return all;
}

const press = (attack) => ({ ...NO_INTENT, attack });

test('a light attack in range hits and damages the opponent', () => {
  const { a, b } = duel(1.6);
  const events = step(a, b, 0.6, press('light'));
  assert.ok(events.some((e) => e.type === 'hit'));
  assert.ok(b.hp < 100);
  assert.equal(a.combo, 1);
});

test('an attack out of range whiffs', () => {
  const { a, b } = duel(5);
  const events = step(a, b, 0.6, press('light'));
  assert.ok(events.some((e) => e.type === 'whiff'));
  assert.equal(b.hp, 100);
});

test('blocking reduces damage and drains stamina instead of health', () => {
  const free = duel(1.6);
  step(free.a, free.b, 0.6, press('heavy'));
  const guarded = duel(1.6);
  const block = { ...NO_INTENT, block: true };
  const events = [];
  for (let t = 0; t < 1; t += 1 / 60) {
    const ev = [];
    guarded.a.update(1 / 60, t === 0 ? press('heavy') : NO_INTENT, guarded.b, ev);
    guarded.b.update(1 / 60, block, guarded.a, ev);
    ev.forEach((e) => { if (e.type === 'attackActive') resolveAttack(e.fighter, guarded.b, ev); });
    events.push(...ev);
  }
  assert.ok(events.some((e) => e.type === 'block'));
  assert.ok(guarded.b.hp > free.b.hp, 'blocked hit should hurt less');
  assert.ok(guarded.b.stamina < 100, 'blocking should cost stamina');
});

test('special needs 50 energy and spends it', () => {
  const { a, b } = duel(1.6);
  let events = step(a, b, 0.2, press('special'));
  assert.ok(events.some((e) => e.type === 'noEnergy'));
  a.energy = 60;
  events = step(a, b, 0.8, press('special'));
  assert.ok(events.some((e) => e.type === 'hit' && e.kind === 'special'));
  assert.ok(a.energy < 20);
});

test('dash grants brief invulnerability and costs stamina', () => {
  const { a, b } = duel(1.6);
  step(a, b, 0.05, { ...NO_INTENT, dash: true });
  assert.ok(a.stamina < 100);
  assert.ok(a.invuln > 0 || a.dashTimer > 0);
  const events = [];
  a.invuln = 0.1;
  b.attack = { kind: 'light', t: 0.2, hitDone: false, step: 0 };
  resolveAttack(b, a, events);
  assert.ok(events.some((e) => e.type === 'dodge'));
  assert.equal(a.hp, 100);
});

test('jump leaves the ground and lands again', () => {
  const { a, b } = duel(3);
  step(a, b, 0.05, { ...NO_INTENT, jump: true });
  assert.ok(a.y > 0);
  const events = step(a, b, 1.0);
  assert.equal(a.y, 0);
  assert.ok(events.some((e) => e.type === 'land'));
});

test('fighters are held inside the arena', () => {
  const { a, b } = duel(3);
  a.x = 50; a.z = 0;
  step(a, b, 0.05);
  assert.ok(Math.hypot(a.x, a.z) <= ARENA_RADIUS + 1e-6);
});

test('fighters always turn to face each other', () => {
  const { a, b } = duel(3);
  a.facing = 0;
  step(a, b, 0.5);
  assert.ok(Math.abs(a.facing - Math.PI / 2) < 0.05);
});

test('separate() pushes overlapping fighters apart', () => {
  const { a, b } = duel(0.2);
  separate(a, b, 1.05);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1.05 - 1e-6);
});

test('enough damage knocks a fighter out and ends their control', () => {
  const { a, b } = duel(1.6);
  b.hp = 5;
  const events = step(a, b, 0.6, press('heavy'));
  assert.ok(events.some((e) => e.type === 'ko'));
  assert.equal(b.dead, true);
  assert.equal(b.hp, 0);
});

test('light attacks chain through three steps', () => {
  const { a, b } = duel(5);
  const steps = [];
  for (let n = 0; n < 3; n += 1) {
    const ev = step(a, b, 0.4, press('light'));
    ev.filter((e) => e.type === 'attackStart').forEach((e) => steps.push(e.step));
  }
  assert.deepEqual(steps, [0, 1, 2]);
});

test('a button pressed just before recovery ends is buffered and still attacks', () => {
  const { a, b } = duel(5);
  step(a, b, 0.5, press('heavy'));                 // heavy cooldown (0.62s) has ~0.12s left
  const events = step(a, b, 0.5, press('light'));  // press within the 0.18s buffer window
  assert.ok(events.some((e) => e.type === 'attackStart' && e.kind === 'light'));
});

test('a button pressed far too early is NOT buffered', () => {
  const { a, b } = duel(5);
  step(a, b, 0.1, press('heavy'));
  const events = step(a, b, 0.5, press('light'));
  assert.ok(!events.some((e) => e.type === 'attackStart' && e.kind === 'light'));
});

test('energy never becomes NaN after any attack', () => {
  for (const kind of ['light', 'heavy', 'special']) {
    const { a, b } = duel(1.6);
    a.energy = 80;
    step(a, b, 1, press(kind));
    assert.ok(Number.isFinite(a.energy) && Number.isFinite(b.energy), kind);
  }
});

test('attack data stays balanced: stronger moves are slower', () => {
  assert.ok(ATTACKS.light.cooldown < ATTACKS.heavy.cooldown);
  assert.ok(ATTACKS.heavy.cooldown < ATTACKS.special.cooldown);
});
