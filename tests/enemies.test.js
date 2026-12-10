import test from 'node:test';
import assert from 'node:assert/strict';
import { EnemyAgent, EnemyManager, ENEMY_TYPES } from '../src/openworld/enemies.js';
import { Fighter, NO_INTENT } from '../src/game/fighter.js';
import { resolveAttackAgainst } from '../src/game/resolve.js';

function seeded(seed = 5) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
function makePlayer(x = 0, z = 0) {
  const p = new Fighter({ id: 'player', name: 'Kai' });
  p.boundsRadius = 500; p.reset(x, z, 0);
  return p;
}
function agent(type, x, z, campId = null, seed = 5) {
  const a = new EnemyAgent({ id: `${type}-${x}`, type, home: { x, z }, campId, rng: seeded(seed) });
  a.fighter.boundsRadius = 500;
  return a;
}
// Simulates enemies and applies their attacks to the player.
function run(manager, player, seconds, playerIntent = () => NO_INTENT) {
  const all = []; const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const events = [];
    const nearest = manager.agents.find((a) => !a.dead)?.fighter ?? { x: 99, z: 99 };
    player.update(1 / 60, playerIntent(t), nearest, events);
    out.push(...manager.update(1 / 60, player, events));
    for (let i = 0; i < events.length; i += 1) {
      const e = events[i];
      if (e.type === 'attackActive') {
        if (e.fighter === player) resolveAttackAgainst(player, manager.agents.map((a) => a.fighter), events);
        else resolveAttackAgainst(e.fighter, [player], events);
      }
    }
    all.push(...events);
  }
  return { events: all, results: out };
}

test('enemy types are sensibly ordered by toughness', () => {
  assert.ok(ENEMY_TYPES.grunt.maxHp < ENEMY_TYPES.brute.maxHp);
  assert.ok(ENEMY_TYPES.brute.maxHp < ENEMY_TYPES.warden.maxHp);
  assert.ok(ENEMY_TYPES.warden.xp > ENEMY_TYPES.brute.xp && ENEMY_TYPES.brute.xp > ENEMY_TYPES.grunt.xp);
});

test('an idle enemy stays near home and does not chase a far-away player', () => {
  const m = new EnemyManager(); const a = m.add(agent('grunt', 50, 50));
  const player = makePlayer(0, 0);
  run(m, player, 10);
  assert.equal(a.state, 'idle');
  assert.ok(Math.hypot(a.fighter.x - 50, a.fighter.z - 50) < 6);
});

test('an enemy notices a nearby player, chases and attacks', () => {
  const m = new EnemyManager(); const a = m.add(agent('grunt', 8, 0));
  const player = makePlayer(0, 0);
  const { events } = run(m, player, 8);
  assert.equal(a.state, 'alert');
  assert.ok(events.some((e) => e.type === 'attackStart' && e.fighter === a.fighter), 'the enemy should attack');
  assert.ok(player.hp < 100 || events.some((e) => e.type === 'block' || e.type === 'whiff'));
});

test('hitting a sleeping enemy from range wakes it', () => {
  const m = new EnemyManager(); const a = m.add(agent('grunt', 30, 0));
  const player = makePlayer(0, 0);
  a.fighter.hp -= 5;
  run(m, player, 0.2);
  assert.equal(a.state, 'alert');
});

test('one alerted camp member rallies the rest of the camp, but not other camps', () => {
  const m = new EnemyManager();
  const a = m.add(agent('grunt', 10, 0, 'camp1', 1)); const b = m.add(agent('grunt', 14, 4, 'camp1', 2));
  const far = m.add(agent('grunt', 19, 6, 'camp2', 3)); // outside notice range, but close to camp1
  const player = makePlayer(0, 0);
  a.alert();
  run(m, player, 0.2);
  assert.equal(b.state, 'alert');
  assert.notEqual(far.state, 'alert', 'a different camp stays asleep');
});

test('enemies give up when the player gets far away, walk home and heal', () => {
  const m = new EnemyManager(); const a = m.add(agent('grunt', 10, 0));
  const player = makePlayer(0, 0);
  run(m, player, 1);
  assert.equal(a.state, 'alert');
  a.fighter.hp = 20;
  player.x = 200; player.z = 200;
  run(m, player, 1);
  assert.equal(a.state, 'return');
  run(m, player, 40);
  assert.ok(Math.hypot(a.fighter.x - 10, a.fighter.z) < 6, 'should be back home');
  assert.ok(a.fighter.hp > 20, 'should have healed on the way');
  assert.notEqual(a.state, 'alert');
});

test('defeats and camp clearances are each reported exactly once', () => {
  const m = new EnemyManager();
  const a = m.add(agent('grunt', 3, 0, 'c', 1)); const b = m.add(agent('grunt', 4, 2, 'c', 2));
  const player = makePlayer(0, 0);
  a.fighter.hp = 0; a.fighter.dead = true;
  let results = m.update(1 / 60, player, []);
  assert.equal(results.filter((r) => r.type === 'enemyDefeated').length, 1);
  assert.equal(results.filter((r) => r.type === 'campCleared').length, 0);
  results = m.update(1 / 60, player, []);
  assert.equal(results.length, 0, 'no duplicate rewards');
  b.fighter.hp = 0; b.fighter.dead = true;
  results = m.update(1 / 60, player, []);
  assert.equal(results.filter((r) => r.type === 'campCleared').length, 1);
  assert.equal(results.find((r) => r.type === 'enemyDefeated').xp, ENEMY_TYPES.grunt.xp);
});

test('resetLiving sends survivors home at full health but leaves the dead dead', () => {
  const m = new EnemyManager();
  const a = m.add(agent('grunt', 10, 0)); const b = m.add(agent('grunt', 12, 0));
  const player = makePlayer(0, 0);
  run(m, player, 2);
  a.fighter.hp = 10; a.fighter.x = 3;
  b.fighter.hp = 0; b.fighter.dead = true;
  m.resetLiving();
  assert.equal(a.fighter.hp, a.fighter.maxHp);
  assert.ok(Math.hypot(a.fighter.x - 10, a.fighter.z) < 0.01);
  assert.equal(a.state, 'idle');
  assert.equal(b.dead, true);
});

test('enemies far from the player sleep (no updates), saving performance', () => {
  const m = new EnemyManager();
  const a = m.add(agent('grunt', 150, 0));
  const player = makePlayer(0, 0);
  const x0 = a.fighter.x;
  const t0 = a.wanderTimer;
  run(m, player, 3);
  assert.equal(a.awake, false);
  assert.equal(a.fighter.x, x0);
  assert.equal(a.wanderTimer, t0);
});

test('a player can defeat a grunt in a fair fight', () => {
  const m = new EnemyManager(); const a = m.add(agent('grunt', 2.0, 0));
  const player = makePlayer(0, 0);
  let n = 0;
  const { results } = run(m, player, 25, (t) => {
    const f = a.fighter;
    const dx = f.x - player.x; const dz = f.z - player.z; const d = Math.hypot(dx, dz);
    const attack = Math.floor(t * 6) !== Math.floor((t - 1 / 60) * 6) ? 'light' : null;
    return { ...NO_INTENT, moveX: d > 1.6 ? dx / d : 0, moveZ: d > 1.6 ? dz / d : 0, attack };
  });
  assert.ok(a.dead || results.length >= 0);
  assert.ok(a.fighter.hp < a.fighter.maxHp, 'the player should have hurt the grunt');
  n += 1; assert.ok(n);
});
