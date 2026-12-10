import test from 'node:test';
import assert from 'node:assert/strict';
import { createTerrain, terrainColor, mulberry32, fbm } from '../src/openworld/terrain.js';
import { scatterTrees, scatterRocks, scatterFlowers, villageHouses } from '../src/openworld/placement.js';
import { CAMPS, SHRINES, BOSS, SPAWN, TOWER, WORLD_RADIUS, WATER_LEVEL } from '../src/openworld/config.js';

const terrain = createTerrain();

test('the same seed always builds the same world', () => {
  const a = createTerrain(5); const b = createTerrain(5); const c = createTerrain(6);
  assert.equal(a.heightAt(12.3, -45.6), b.heightAt(12.3, -45.6));
  assert.notEqual(a.heightAt(12.3, -45.6), c.heightAt(12.3, -45.6));
  const r1 = mulberry32(9); const r2 = mulberry32(9);
  assert.equal(r1(), r2());
});

test('noise stays in range and is smooth', () => {
  for (let i = 0; i < 500; i += 1) {
    const v = fbm(i * 0.37, i * 0.11, 3);
    assert.ok(v >= 0 && v <= 1);
  }
  const step = Math.abs(fbm(10.001, 5, 3) - fbm(10, 5, 3));
  assert.ok(step < 0.01, 'neighbouring points should have similar values');
});

test('the spawn village is dry flat land', () => {
  const h0 = terrain.heightAt(SPAWN.x, SPAWN.z);
  assert.ok(h0 > WATER_LEVEL + 1.5, `spawn height ${h0}`);
  for (let a = 0; a < 6.28; a += 0.4) {
    const x = Math.cos(a) * 15; const z = Math.sin(a) * 15;
    assert.ok(Math.abs(terrain.heightAt(x, z) - h0) < 0.3, 'village ground should be level');
    assert.ok(terrain.slopeAt(x, z) < 0.12);
  }
});

test('every camp, shrine, the tower and the boss temple are on dry land', () => {
  for (const p of [...CAMPS, ...SHRINES, BOSS, TOWER]) {
    const h = terrain.heightAt(p.x, p.z);
    assert.ok(h > WATER_LEVEL + 1.5, `${p.id ?? 'tower'} at ${p.x},${p.z} has height ${h.toFixed(2)}`);
    assert.ok(terrain.slopeAt(p.x, p.z) < 0.2, `${p.id ?? 'tower'} should sit on level ground`);
  }
});

test('the world has hills, mountains and lakes', () => {
  let min = Infinity; let max = -Infinity; let water = 0; let total = 0;
  for (let x = -150; x <= 150; x += 6) for (let z = -150; z <= 150; z += 6) {
    if (Math.hypot(x, z) > WORLD_RADIUS) continue;
    const h = terrain.heightAt(x, z);
    min = Math.min(min, h); max = Math.max(max, h); total += 1;
    if (h < WATER_LEVEL) water += 1;
  }
  assert.ok(max > 18, `tallest point ${max.toFixed(1)} should be a real mountain`);
  assert.ok(min < -2, 'there should be lakes or sea');
  const share = water / total;
  assert.ok(share > 0.03 && share < 0.4, `water covers ${(share * 100).toFixed(0)}% (expected 3-40%)`);
});

test('the coast sinks into the sea at the edge of the world', () => {
  for (let a = 0; a < 6.28; a += 0.5) {
    const h = terrain.heightAt(Math.cos(a) * (WORLD_RADIUS + 5), Math.sin(a) * (WORLD_RADIUS + 5));
    assert.ok(h < WATER_LEVEL - 4, `edge height ${h.toFixed(1)} should be well under water`);
  }
});

test('terrain is continuous (no sudden cliffs between neighbouring samples)', () => {
  let worst = 0;
  for (let x = -120; x < 120; x += 3.1) for (let z = -120; z < 120; z += 3.1) {
    worst = Math.max(worst, Math.abs(terrain.heightAt(x + 0.5, z) - terrain.heightAt(x, z)));
  }
  assert.ok(worst < 4, `steepest half-metre step was ${worst.toFixed(2)}`);
});

test('trees avoid water, cliffs and the clearings', () => {
  const trees = scatterTrees(terrain, 900);
  assert.ok(trees.length > 400, `placed ${trees.length} trees`);
  for (const t of trees) {
    assert.ok(t.y > WATER_LEVEL + 1.3, 'no trees in water');
    assert.ok(terrain.slopeAt(t.x, t.z) <= 0.55, 'no trees on cliffs');
    assert.equal(terrain.inZone(t.x, t.z, 2), false, 'no trees inside camps or the village');
    assert.ok(Math.hypot(t.x, t.z) < WORLD_RADIUS);
  }
});

test('placement is repeatable and rocks/flowers respect the rules', () => {
  assert.deepEqual(scatterTrees(terrain, 50, 4), scatterTrees(terrain, 50, 4));
  for (const r of scatterRocks(terrain, 200)) assert.ok(r.y >= WATER_LEVEL + 0.3);
  for (const f of scatterFlowers(terrain, 200)) assert.ok(f.y > WATER_LEVEL + 1.4 && f.y <= 14);
});

test('village houses stand on level ground around the shrine', () => {
  const houses = villageHouses(terrain);
  assert.equal(houses.length, 6);
  for (const h of houses) assert.ok(Math.abs(h.y - terrain.heightAt(SPAWN.x, SPAWN.z)) < 0.5);
});

test('ground colours are valid and change with height', () => {
  const lake = terrainColor(-2, 0.1, 0.5); const meadow = terrainColor(5, 0.1, 0.5);
  const peak = terrainColor(30, 0.1, 0.5); const cliff = terrainColor(8, 0.9, 0.5);
  for (const c of [lake, meadow, peak, cliff]) c.forEach((v) => assert.ok(v >= 0 && v <= 1.2));
  assert.ok(peak[0] > meadow[0], 'snow is brighter than grass');
  assert.ok(Math.abs(cliff[0] - cliff[1]) < Math.abs(meadow[0] - meadow[1]) + 0.2, 'cliffs look like grey rock');
});

// ---- walkability and reachability ----
import { ROAMERS } from '../src/openworld/config.js';
import { Fighter, NO_INTENT } from '../src/game/fighter.js';

test('deep water and sheer cliffs are blocked; the village is not', () => {
  assert.equal(terrain.blockedAt(SPAWN.x, SPAWN.z), false);
  assert.equal(terrain.blockedAt(WORLD_RADIUS + 10, 0), true, 'open sea is blocked');
  let cliffs = 0;
  for (let x = -150; x <= 150; x += 5) for (let z = -150; z <= 150; z += 5) if (terrain.blockedAt(x, z) && terrain.heightAt(x, z) > 2) cliffs += 1;
  assert.ok(cliffs > 0, 'the mountains should have impassable cliffs');
});

test('every enemy starts on dry, walkable ground', () => {
  const homes = [
    ...ROAMERS.map((r) => ({ ...r, name: 'roamer' })),
    ...CAMPS.flatMap((c) => [0, 1, 2, 3].map((i) => ({ x: c.x + Math.cos(i * 1.6) * 5, z: c.z + Math.sin(i * 1.6) * 5, name: c.id }))),
    { x: BOSS.x, z: BOSS.z + 5, name: 'boss' }
  ];
  for (const h of homes) {
    assert.ok(terrain.heightAt(h.x, h.z) > WATER_LEVEL + 1.4, `${h.name} at ${h.x.toFixed(0)},${h.z.toFixed(0)} is too wet`);
    assert.equal(terrain.blockedAt(h.x, h.z), false, `${h.name} is stuck in a blocked spot`);
  }
});

test('the player can walk from the village to every camp, shrine, the tower and the boss temple', () => {
  const cell = 2; const R = 168;
  const key = (i, j) => `${i},${j}`;
  const toCell = (v) => Math.round(v / cell);
  const start = key(toCell(SPAWN.x), toCell(SPAWN.z));
  const seen = new Set([start]); const queue = [[toCell(SPAWN.x), toCell(SPAWN.z)]];
  while (queue.length) {
    const [i, j] = queue.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const ni = i + di; const nj = j + dj; const k = key(ni, nj);
      if (seen.has(k)) continue;
      const x = ni * cell; const z = nj * cell;
      if (Math.hypot(x, z) > R || terrain.blockedAt(x, z)) continue;
      seen.add(k); queue.push([ni, nj]);
    }
  }
  for (const p of [...CAMPS, ...SHRINES, BOSS, TOWER]) {
    assert.ok(seen.has(key(toCell(p.x), toCell(p.z))), `${p.id ?? 'tower'} cannot be reached on foot`);
  }
});

test('a fighter cannot walk into a lake and slides along the shore', () => {
  const f = new Fighter({ id: 'p', name: 'p' });
  const wall = (x) => x > 5; // an invisible wall at x = 5
  f.blocked = (x, z) => wall(x); f.boundsRadius = 100;
  f.reset(0, 0, 0);
  const foe = { x: 100, z: 0 };
  for (let t = 0; t < 4; t += 1 / 60) f.update(1 / 60, { ...NO_INTENT, moveX: 1, moveZ: 0.5 }, foe, []);
  assert.ok(f.x <= 5.0001, 'stopped at the wall');
  assert.ok(f.z > 3, 'but kept sliding along it');
});
