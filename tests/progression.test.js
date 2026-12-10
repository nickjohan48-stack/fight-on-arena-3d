import test from 'node:test';
import assert from 'node:assert/strict';
import { Progress, maxHpForLevel, damageScaleForLevel, CAMPS_NEEDED } from '../src/openworld/progression.js';
import { CAMPS, SHRINES, BOSS, SAVE_KEY, MAX_LEVEL } from '../src/openworld/config.js';

const memory = () => { const d = {}; return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; }, d }; };

test('experience levels the player up, with overflow carried over', () => {
  const p = new Progress();
  assert.equal(p.level, 1);
  const need = p.xpToNext;
  assert.equal(p.addXp(need - 1), 0);
  assert.equal(p.addXp(5), 1);
  assert.equal(p.level, 2);
  assert.equal(p.xp, 4);
});

test('a big reward can give several levels, and the level cap holds', () => {
  const p = new Progress();
  assert.ok(p.addXp(1000) >= 3);
  p.addXp(1e6);
  assert.equal(p.level, MAX_LEVEL);
  assert.ok(p.xp < p.xpToNext);
});

test('levels make the player tougher and stronger', () => {
  assert.ok(maxHpForLevel(5) > maxHpForLevel(1));
  assert.ok(damageScaleForLevel(5) > damageScaleForLevel(1));
  assert.equal(maxHpForLevel(1), 100);
  assert.equal(damageScaleForLevel(1), 1);
});

test('quests track camps, shrines and the boss', () => {
  const p = new Progress();
  let q = p.getQuests();
  assert.equal(q.length, 3);
  assert.ok(q.every((x) => !x.done) || q[1].progress === 1);
  CAMPS.slice(0, CAMPS_NEEDED).forEach((c) => p.clearCamp(c.id));
  assert.equal(p.getQuests()[0].done, true);
  SHRINES.forEach((s) => p.findShrine(s.id));
  assert.equal(p.getQuests()[1].done, true);
  assert.equal(p.getQuests()[2].done, false);
  p.bossDefeated = true;
  assert.equal(p.getQuests()[2].done, true);
});

test('clearing the same camp twice only counts once', () => {
  const p = new Progress();
  assert.equal(p.clearCamp('hollow'), true);
  assert.equal(p.clearCamp('hollow'), false);
  assert.equal(p.campsCleared.size, 1);
});

test('the objective points at the nearest open camp, then the boss, then free roam', () => {
  const p = new Progress();
  const here = { x: 62, z: -30 };
  assert.match(p.objective(here).text, /Hollow Camp/);
  CAMPS.slice(0, CAMPS_NEEDED).forEach((c) => p.clearCamp(c.id));
  const o = p.objective(here);
  assert.equal(o.x, BOSS.x);
  p.bossDefeated = true;
  SHRINES.forEach((s) => p.findShrine(s.id));
  assert.equal(p.objective(here).x, null);
});

test('progress survives a save and load round trip', () => {
  const store = memory();
  const a = new Progress(store);
  a.addXp(200); a.kills = 7; a.clearCamp('ashen'); a.findShrine('circle'); a.setCheckpoint(SHRINES[1]); a.timeOfDay = 0.6; a.bossDefeated = true;
  assert.equal(a.save(), true);
  const b = new Progress(store);
  assert.equal(b.hasSave(), true);
  assert.equal(b.load(), true);
  assert.equal(b.level, a.level); assert.equal(b.xp, a.xp); assert.equal(b.kills, 7);
  assert.ok(b.campsCleared.has('ashen')); assert.ok(b.shrinesFound.has('circle'));
  assert.equal(b.checkpoint.id, 'circle'); assert.equal(b.bossDefeated, true);
  assert.ok(Math.abs(b.timeOfDay - 0.6) < 1e-9);
});

test('corrupt or tampered saves are rejected safely', () => {
  const store = memory();
  const p = new Progress(store);
  store.setItem(SAVE_KEY, '{not json');
  assert.equal(p.load(), false);
  store.setItem(SAVE_KEY, JSON.stringify({ v: 99 }));
  assert.equal(p.load(), false);
  store.setItem(SAVE_KEY, JSON.stringify({ v: 1, level: 9999, xp: 'lots', camps: ['fake', 'hollow'], checkpoint: { id: 'nope', x: 1, z: 1 }, time: 7.25 }));
  assert.equal(p.load(), true);
  assert.equal(p.level, MAX_LEVEL);
  assert.equal(p.xp, 0);
  assert.deepEqual([...p.campsCleared], ['hollow']);
  assert.equal(p.checkpoint.id, 'village', 'a bad checkpoint falls back to the village');
  assert.ok(p.timeOfDay >= 0 && p.timeOfDay < 1);
});

test('wipe clears the save and resets progress; no storage is fine', () => {
  const store = memory();
  const p = new Progress(store);
  p.addXp(100); p.save(); p.wipe();
  assert.equal(p.hasSave(), false); assert.equal(p.level, 1);
  const noStore = new Progress(null);
  assert.equal(noStore.save(), false); assert.equal(noStore.load(), false);
});
