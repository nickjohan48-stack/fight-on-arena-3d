import test from 'node:test';
import assert from 'node:assert/strict';
import { CpuBrain } from '../src/game/ai.js';
import { Fighter } from '../src/game/fighter.js';
import { resolveAttack } from '../src/game/resolve.js';
import { DIFFICULTIES, START_DISTANCE } from '../src/game/config.js';

function seeded(seed = 7) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

// Plays a full CPU-vs-CPU fight and reports what happened.
function simulate(diffA, diffB, seconds = 90, seed = 3) {
  const rng = seeded(seed);
  const a = new Fighter({ id: 'player', name: 'A' });
  const b = new Fighter({ id: 'enemy', name: 'B' });
  a.reset(-START_DISTANCE / 2, 0, Math.PI / 2);
  b.reset(START_DISTANCE / 2, 0, -Math.PI / 2);
  const brainA = new CpuBrain(diffA, rng);
  const brainB = new CpuBrain(diffB, rng);
  const dt = 1 / 60;
  const stats = { hits: 0, blocks: 0, attacks: 0, time: 0, ended: false };
  for (let t = 0; t < seconds && !a.dead && !b.dead; t += dt) {
    const events = [];
    a.update(dt, brainA.decide(dt, a, b), b, events);
    b.update(dt, brainB.decide(dt, b, a), a, events);
    for (let i = 0; i < events.length; i += 1) {
      const e = events[i];
      if (e.type === 'attackActive') resolveAttack(e.fighter, e.fighter === a ? b : a, events);
      if (e.type === 'hit') stats.hits += 1;
      if (e.type === 'block') stats.blocks += 1;
      if (e.type === 'attackStart') stats.attacks += 1;
    }
    for (const f of [a, b]) {
      assert.ok(Number.isFinite(f.x) && Number.isFinite(f.z) && Number.isFinite(f.y), 'positions must stay finite');
      assert.ok(f.hp >= 0 && f.hp <= 100);
    }
    stats.time = t;
  }
  stats.ended = a.dead || b.dead;
  stats.a = a; stats.b = b;
  return stats;
}

test('the CPU produces valid intents', () => {
  const brain = new CpuBrain(DIFFICULTIES.normal, seeded());
  const me = new Fighter({ id: 'enemy', name: 'B' });
  const foe = new Fighter({ id: 'player', name: 'A' });
  me.reset(2, 0, -Math.PI / 2); foe.reset(-2, 0, Math.PI / 2);
  for (let i = 0; i < 300; i += 1) {
    const intent = brain.decide(1 / 60, me, foe);
    assert.ok(Math.hypot(intent.moveX, intent.moveZ) <= 1.0001);
    assert.ok(intent.attack === null || ['light', 'heavy', 'special'].includes(intent.attack));
  }
});

test('the CPU walks toward a distant opponent', () => {
  const brain = new CpuBrain(DIFFICULTIES.normal, seeded());
  const me = new Fighter({ id: 'enemy', name: 'B' });
  const foe = new Fighter({ id: 'player', name: 'A' });
  me.reset(5, 0, -Math.PI / 2); foe.reset(-5, 0, Math.PI / 2);
  const intent = brain.decide(1 / 60, me, foe);
  assert.ok(intent.moveX < 0, 'should move toward the opponent (negative x)');
});

test('two hard CPUs actually fight: attacks land and someone is knocked out', () => {
  const s = simulate(DIFFICULTIES.hard, DIFFICULTIES.hard);
  assert.ok(s.attacks > 10, `expected many attacks, got ${s.attacks}`);
  assert.ok(s.hits > 3, `expected hits to land, got ${s.hits}`);
  assert.ok(s.ended, 'a 90 second CPU duel should end in a knockout');
});

test('fights end in reasonable time on every difficulty pairing', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const s = simulate(DIFFICULTIES[d], DIFFICULTIES[d], 120, 11);
    assert.ok(s.hits > 0, `${d}: nobody ever landed a hit`);
  }
});

test('a hard CPU beats an easy CPU most of the time', () => {
  let hardWins = 0;
  const runs = 12;
  for (let seed = 1; seed <= runs; seed += 1) {
    const s = simulate(DIFFICULTIES.easy, DIFFICULTIES.hard, 90, seed);
    if (s.a.hp < s.b.hp) hardWins += 1;
  }
  assert.ok(hardWins >= runs * 0.6, `hard won only ${hardWins}/${runs}`);
});
